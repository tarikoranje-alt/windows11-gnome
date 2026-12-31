// Windows 11 widget paneli (Super+W ya da çubuktaki hava düğmesi). Kartlar widgetlar.js'de.
//  - Kartın başlığından tutup sürükleyerek yeri değişir; üç noktasında ayarları, taşıma ve kaldırma var.
//  - "Widget ekle" bütün türleri gösterir. Dizilim ~/.config/win11/widgetlar.json'da durur.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import {cev, saatYaz, uzunTarih} from './dil.js';
import {conf, confYaz} from './win-ortak.js';
import {basta, bosAlan, dikey, yan} from './cubuk.js';
import {TURLER, hava, havaIstemci, oku, sayacDur} from './widgetlar.js';

const V = Clutter.Orientation.VERTICAL;
const ORTA = Clutter.ActorAlign.CENTER;
const DOSYA = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'widgetlar.json']);
const SUTUN = 293, ARA = 12, KENAR = 42;        // sütun eni, aralık, panelin iki yan boşluğu
const ILK = [['hava', 0], ['takvim', 0], ['sistem', 0], ['medya', 1], ['yapilacak', 1], ['not', 1], ['dosyalar', 1]];

function dizilimOku() {
    try {
        const d = JSON.parse(oku(DOSYA));
        if (Array.isArray(d.liste)) {
            return {sutun: Math.max(1, Math.min(3, Math.round(d.sutun) || 2)),
                liste: d.liste.filter(w => Object.hasOwn(TURLER, w?.tur)).map(w => ({...w, s: Math.max(0, Math.min(2, Math.round(w.s) || 0))}))};
        }
    } catch {}
    return ilkDizilim();
}
const ilkDizilim = () => ({sutun: 2, liste: ILK.map(([tur, s]) => ({tur, s}))});

export function panoSinifi(Modal, yardim) {
    return class Pano extends Modal {
        constructor(win) {
            super('win-pano');
            this.win = win;
            this.yardim = yardim;           // recentFiles, relTime, launchUri
            this._d = dizilimOku();
            this._canli = [];
            const ust = new St.BoxLayout({style_class: 'win-pano-ust', x_expand: true});
            this._saat = new St.Label({style_class: 'win-pano-saat', y_align: ORTA});
            this._tarih = new St.Label({style_class: 'win-pano-tarih', y_align: ORTA, x_expand: true});
            ust.add_child(this._saat);
            ust.add_child(this._tarih);
            this._ekleBtn = new St.Button({style_class: 'win-pano-ikon', can_focus: true, y_align: ORTA, accessible_name: cev('Widget ekle'),
                child: new St.Icon({icon_name: 'list-add-symbolic', icon_size: 16})});
            this._ekleBtn.connect('clicked', () => this._sayfa(!this._galeri));
            const daha = new St.Button({style_class: 'win-pano-ikon', can_focus: true, y_align: ORTA, accessible_name: cev('Panel ayarları'),
                child: new St.Icon({icon_name: 'view-more-horizontal-symbolic', icon_size: 16})});
            daha.connect('clicked', () => this._panelMenu(daha));
            ust.add_child(this._ekleBtn);
            ust.add_child(daha);
            this.box.add_child(ust);
            this._sv = new St.ScrollView({x_expand: true, y_expand: true, overlay_scrollbars: true,
                hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
            this._ic = new St.BoxLayout({orientation: V});
            this._sv.set_child(this._ic);
            this.box.add_child(this._sv);
        }

        // bir kart doldurulamazsa panel yine de açılır
        dene(fn) {
            try {
                return fn.call(this);
            } catch (e) {
                logError(e, 'Windows11: widget paneli');
                return null;
            }
        }

        // ------------------------------------------------ dizilim
        _yaz() {
            this.dene(() => {
                GLib.mkdir_with_parents(GLib.path_get_dirname(DOSYA), 0o755);
                GLib.file_set_contents(DOSYA, JSON.stringify(this._d));
            });
        }

        // kartın bir ayarı (not yazısı gibi sık değişenler kartı yeniden kurmaz)
        koy(w, k, v) {
            w[k] = v;
            this._yaz();
        }

        // ekrana sığan sütun sayısı
        _n() {
            const m = this._monitor(), b = bosAlan(m);
            return Math.max(1, Math.min(this._d.sutun, Math.floor((b.w - 24 - KENAR + ARA) / (SUTUN + ARA))));
        }

        _sutundakiler(s) {
            const n = this._n();
            return this._d.liste.filter(w => Math.min(w.s, n - 1) === s);
        }

        // w kartını s sütununda önceki sıradaki i. yere koy
        _tasi(w, s, i) {
            const l = this._sutundakiler(s).filter(o => o !== w), sonraki = l[i];
            this._d.liste = this._d.liste.filter(o => o !== w);
            w.s = s;
            this._d.liste.splice(sonraki ? this._d.liste.indexOf(sonraki) : this._d.liste.length, 0, w);
            this._yaz();
            this._doldur();
        }

        _ekle(tur) {
            const n = this._n(), dolu = [...Array(n).keys()].map(s => this._sutunlar?.[s] ?? 0);
            this._d.liste.push({tur, s: dolu.indexOf(Math.min(...dolu))});
            this._yaz();
            this._sayfa(false);
            // yeni kart görünsün
            this._kaydir = GLib.idle_add(GLib.PRIORITY_LOW, () => {
                this._kaydir = 0;
                const a = this._sv.vadjustment;
                a.ease(a.upper - a.page_size, {duration: 250, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
                return GLib.SOURCE_REMOVE;
            });
        }

        // ------------------------------------------------ çizim
        _bosalt() {
            if (this._kur)
                GLib.source_remove(this._kur);
            this._kur = 0;
            for (const c of this._canli)
                this.dene(() => c.kapan?.());
            this._canli = [];
            this._ic.destroy_all_children();
        }

        // kapandıktan sonra kartlar bellekte durmaz
        _bosal() {
            this._bosalt();
            this._kaplar = null;
        }

        _sayfa(galeri, parca = false) {
            this._galeri = galeri;
            this._ekleBtn.child.icon_name = galeri ? 'win-geri-symbolic' : 'list-add-symbolic';
            this._doldur(parca);
            this._sv.vadjustment.value = 0;
        }

        _doldur(parca = false) {
            const y = this._sv.vadjustment.value;
            // yeni kart en kısa sütuna gider: galeri açılırken boyları sakla
            if (this._galeri && this._kaplar)
                this._sutunlar = this._kaplar.map(k => k.get_children().reduce((t, c) => t + c.height, 0));
            this._bosalt();
            this._kaplar = null;
            if (this._galeri) {
                this._galeriDoldur();
                return;
            }
            const satir = new St.BoxLayout({style_class: 'win-pano-ikili', x_expand: true});
            this._ic.add_child(satir);
            this._kaplar = [];
            for (let s = 0; s < this._n(); s++) {
                const k = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true, y_expand: true, reactive: true});
                k._delegate = {
                    handleDragOver: src => (src?.winWidget ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.CONTINUE),
                    acceptDrop: src => {
                        if (!src?.winWidget)
                            return false;
                        const py = global.get_pointer()[1], w = src.winWidget;
                        const i = k.get_children().filter(c => c.winWidget && c.winWidget !== w && c.get_transformed_position()[1] + c.height / 2 < py).length;
                        // sürükleme bitmeden kartı yıkma
                        this._birak = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                            this._birak = 0;
                            this._tasi(w, s, i);
                            return GLib.SOURCE_REMOVE;
                        });
                        return true;
                    },
                };
                satir.add_child(k);
                this._kaplar.push(k);
            }
            // sırayla: soldan sağa, yukarıdan aşağıya
            const sutun = this._kaplar.map((k, s) => this._sutundakiler(s).map(w => [k, w])), is = [];
            for (let i = 0; sutun.some(l => i < l.length); i++)
                is.push(...sutun.filter(l => i < l.length).map(l => l[i]));
            const kur = ([k, w]) => k.add_child(this._kart(w));
            if (!parca) {
                is.forEach(kur);
            } else if (is.length) {
                // açılırken her karede bir kart: panel beklemeden gelir
                this._kur = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 12, () => {
                    kur(is.shift());
                    if (is.length)
                        return GLib.SOURCE_CONTINUE;
                    this._kur = 0;
                    return GLib.SOURCE_REMOVE;
                });
            }
            if (!this._d.liste.length) {
                const b = new St.Button({style_class: 'win-start-more', label: cev('Widget ekle'), can_focus: true, x_align: Clutter.ActorAlign.START});
                b.connect('clicked', () => this._sayfa(true));
                this._kaplar[0].add_child(b);
            }
            this._sv.vadjustment.value = y;
        }

        _kart(w) {
            const t = TURLER[w.tur];
            const k = new St.BoxLayout({orientation: V, style_class: 'win-pano-kart', x_expand: true});
            k.winWidget = w;
            const b = new St.BoxLayout({style_class: 'win-pano-kart-ust', reactive: true, x_expand: true});
            b.add_child(new St.Icon({icon_name: t.simge, icon_size: 16, y_align: ORTA}));
            b.add_child(new St.Label({text: cev(t.ad), y_align: ORTA, x_expand: true}));
            const nokta = new St.Button({style_class: 'win-pano-ikon kucuk', can_focus: true, y_align: ORTA, accessible_name: cev('Widget ayarları'),
                child: new St.Icon({icon_name: 'view-more-horizontal-symbolic', icon_size: 14})});
            nokta.connect('clicked', () => this._kartMenu(w, nokta));
            b.add_child(nokta);
            b._delegate = {winWidget: w,
                getDragActor: () => new Clutter.Clone({source: k, width: k.width, height: k.height}), getDragActorSource: () => k};
            DND.makeDraggable(b, {dragActorOpacity: 190});
            k.add_child(b);
            const ic = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true});
            k.add_child(ic);
            const c = this.dene(() => t.kur(ic, w, this));
            if (c)
                this._canli.push(c);
            return k;
        }

        _galeriDoldur() {
            const l = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true});
            this._ic.add_child(l);
            l.add_child(new St.Label({text: cev('Widget ekle'), style_class: 'win-pano-ay'}));
            for (const [k, t] of Object.entries(TURLER)) {
                const s = new St.BoxLayout({style_class: 'win-ayar-satir', x_expand: true});
                s.add_child(new St.Icon({icon_name: t.simge, icon_size: 24, y_align: ORTA}));
                const y = new St.BoxLayout({orientation: V, x_expand: true, y_align: ORTA});
                y.add_child(new St.Label({text: cev(t.ad)}));
                const alt = new St.Label({text: cev(t.anlat), style_class: 'win-row-sub'});
                alt.clutter_text.set({line_wrap: true, ellipsize: 0});
                y.add_child(alt);
                s.add_child(y);
                const var_ = !t.cok && this._d.liste.some(w => w.tur === k);
                const b = new St.Button({style_class: 'win-start-more', label: var_ ? cev('Eklendi') : cev('Ekle'), y_align: ORTA,
                    can_focus: !var_, reactive: !var_, opacity: var_ ? 130 : 255});
                b.connect('clicked', () => this._ekle(k));
                s.add_child(b);
                l.add_child(s);
            }
        }

        // ------------------------------------------------ menüler
        _menu(oge, items) {
            const [x, y] = oge.get_transformed_position();
            this.win.sagTik.ac(x + oge.width / 2, y + oge.height, items);
        }

        // widgetlar.js'deki ayar tanımından menü satırı
        _ayarSatiri(w, a) {
            const deger = (a.genel ? conf[a.k] : w[a.k]) ?? a.ilk;
            const koy = v => {
                if (a.genel) {
                    confYaz({[a.k]: v});
                    this.win._panoD?.yaz();
                } else {
                    this.koy(w, a.k, v);
                }
                this._doldur();
            };
            if (a.sec)
                return {ad: a.ad, alt: a.sec.map(([v, ad]) => ({ad, secili: v === deger, fn: () => koy(v)}))};
            if (a.coklu) {
                return {ad: a.ad, alt: a.coklu.map(([v, ad]) => ({ad, secili: deger.includes(v),
                    fn: () => koy(deger.includes(v) ? deger.filter(o => o !== v) : [...deger, v])}))};
            }
            return {ad: a.ad, secili: !!deger, fn: () => koy(!deger)};
        }

        _kartMenu(w, oge) {
            const n = this._n(), s = Math.min(w.s, n - 1), l = this._sutundakiler(s), i = l.indexOf(w);
            const ayar = TURLER[w.tur].ayar?.() ?? [];
            this._menu(oge, [
                ...ayar.map(a => this._ayarSatiri(w, a)), ...ayar.length ? [null] : [],
                ...i > 0 ? [{ad: cev('Yukarı taşı'), simge: 'go-up-symbolic', fn: () => this._tasi(w, s, i - 1)}] : [],
                ...i < l.length - 1 ? [{ad: cev('Aşağı taşı'), simge: 'go-down-symbolic', fn: () => this._tasi(w, s, i + 1)}] : [],
                ...s > 0 ? [{ad: cev('Sola taşı'), simge: 'go-previous-symbolic', fn: () => this._tasi(w, s - 1, i)}] : [],
                ...s < n - 1 ? [{ad: cev('Sağa taşı'), simge: 'go-next-symbolic', fn: () => this._tasi(w, s + 1, i)}] : [],
                {ad: cev('Kaldır'), simge: 'edit-delete-symbolic', fn: () => {
                    this._d.liste = this._d.liste.filter(o => o !== w);
                    this._yaz();
                    this._doldur();
                }},
            ]);
        }

        _panelMenu(oge) {
            this._menu(oge, [
                ...[1, 2, 3].map(n => ({ad: n === 1 ? cev('1 sütun') : cev('{0} sütun', n), secili: this._d.sutun === n, fn: () => {
                    this._d.sutun = n;
                    this._yaz();
                    this._yerles();
                    this._doldur();
                }})), null,
                {ad: cev('Widget ekle'), simge: 'list-add-symbolic', fn: () => this._sayfa(true)},
                // notlar silinmesin: yazılı olanlar yeni dizilimde de durur
                {ad: cev('Varsayılan dizilim'), simge: 'view-refresh-symbolic', fn: () => {
                    this._bosalt();
                    const yazili = this._d.liste.filter(w => w.tur === 'not' && w.yazi);
                    this._d = ilkDizilim();
                    if (yazili.length)
                        this._d.liste = [...this._d.liste.filter(w => w.tur !== 'not'), ...yazili.map(w => ({...w, s: 1}))];
                    this._yaz();
                    this._yerles();
                    this._doldur();
                }},
            ]);
        }

        // ------------------------------------------------ açılış
        _sn() {
            this._saat.text = saatYaz(GLib.DateTime.new_now_local());
            for (const c of this._canli)
                this.dene(() => c.saniye?.());
        }

        // panel, düğmesinin olduğu tarafta durur
        _yerles() {
            const m = this._monitor(), b = bosAlan(m), n = this._n();
            const w = n * SUTUN + (n - 1) * ARA + KENAR, h = Math.min(760, b.h - 24);
            const sagda = yan() === 'sag' || !dikey() && basta();
            this.box.set_size(w, h);
            this.box.set_position(sagda ? b.x + b.w - w - 12 : b.x + 12,
                yan() === 'ust' || dikey() && !basta() ? b.y + 12 : b.y + b.h - h - 12);
            this._yon = sagda ? 80 : -80;
        }

        _kapanis() {
            return {translation_x: this._yon / 2};
        }

        toggle() {
            if (this.isOpen)
                this.close();
            else
                this.open();
        }

        open() {
            if (this.isOpen)
                return false;
            Main.overview.hide();
            this.win.cubuk.goster();
            this.dene(() => havaIstemci()?.update());
            if (!super.open())
                return false;
            this._yerles();
            this.dene(() => this._sayfa(false, true));
            this.box.remove_all_transitions();
            this.box.set({opacity: 0, translation_x: this._yon, translation_y: 0});
            this.box.ease({opacity: 255, translation_x: 0, duration: 260, mode: Clutter.AnimationMode.EASE_OUT_EXPO});
            this.root.grab_key_focus();
            this._tarih.text = this._n() > 1 ? uzunTarih(new Date()) : '';
            this._sn();
            this._zaman = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                this._sn();
                return GLib.SOURCE_CONTINUE;
            });
            return true;
        }

        _dur() {
            for (const k of ['_zaman', '_kaydir', '_birak', '_kur']) {
                if (this[k])
                    GLib.source_remove(this[k]);
                this[k] = 0;
            }
        }

        close() {
            if (!this.isOpen)
                return;
            this._dur();
            // kartların arka plan işleri durur; görüntü kapanma animasyonu için kalır
            for (const c of this._canli)
                this.dene(() => c.kapan?.());
            this._canli = [];
            super.close();
        }

        destroy() {
            this._dur();
            this._bosalt();
            sayacDur();
            super.destroy();
        }
    };
}

// görev çubuğundaki düğme: hava varsa derece, yoksa yalnız simge
export class PanoDugme {
    constructor(pano) {
        this._ic = new St.Icon({icon_name: 'weather-few-clouds-symbolic', icon_size: 20, y_align: ORTA, x_align: ORTA});
        this._yazi = new St.Label({y_align: ORTA, x_align: ORTA, style_class: 'win-pano-dugme-yazi', visible: false});
        this._kutu = new St.BoxLayout({style_class: 'win-pano-kart-ust', y_align: ORTA});
        this._kutu.add_child(this._ic);
        this._kutu.add_child(this._yazi);
        this.actor = new St.Button({style_class: 'panel-button win-pano-dugme', can_focus: true, child: this._kutu});
        this.actor.connect('clicked', () => pano.toggle());
        this._h = havaIstemci();
        this._id = this._h?.connect('changed', () => this.yaz()) ?? 0;
        this.yaz();
    }

    dikey(d) {
        this._kutu.orientation = d ? V : Clutter.Orientation.HORIZONTAL;
    }

    yaz() {
        const h = hava();
        this._ic.icon_name = h?.simge ?? 'weather-few-clouds-symbolic';
        this._yazi.visible = !!h;
        this._yazi.text = h?.derece ?? '';
    }

    destroy() {
        if (this._id)
            this._h.disconnect(this._id);
        this.actor.destroy();
    }
}
