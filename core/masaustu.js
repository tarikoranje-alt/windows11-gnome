// Windows masaüstü: Bu Bilgisayar, Geri Dönüşüm Kutusu ve ~/Masaüstü dosyaları.
// Duvar kağıdının hemen üstünde, pencerelerin altında durur (yalnız birincil ekran).
//  - Fare: tıkla / Ctrl / Shift / çerçeveyle seç, sürükleyip yer değiştir, klasöre ya da çöpe
//    bırak, çift tıkla aç, sağ tık menüsü. Klavye: oklar, Enter, F2, Delete, Ctrl+A/C/X/V.
//  - Sil, simgeyi yalnızca masaüstünden kaldırır: uygulama kısayolu silinir, gerçek dosya
//    klasöründe kalıp gizlenir (conf.kaldirilan; Görünüm menüsünden geri gelir).
//  - Yerler ~/.config/win11/masaustu-yer.json'da (hücre olarak) saklanır.
//  - Olayların hepsini katman (_layer) işler; simgeler düğme değil, yalnızca resimdir.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';
import Pango from 'gi://Pango';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import {SagTik, simge, conf, confYaz, terminalAc, uygAd, uygGicon} from './win-ortak.js';
import {cev, dil} from './dil.js';

const BOYLAR = {buyuk: [72, 112, 130], orta: [48, 88, 102], kucuk: [32, 80, 82]};   // simge, hücre g/y
const ATTR = 'standard::name,standard::display-name,standard::type,standard::icon,standard::content-type,' +
    'standard::is-hidden,time::modified,thumbnail::path,access::can-execute';

function acUri(uri) {
    try {
        Gio.AppInfo.launch_default_for_uri(uri, global.create_app_launch_context(0, -1));
    } catch (e) {
        Main.notifyError(cev('Açılamadı'), e.message);
    }
}

const YER = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'masaustu-yer.json']);
const KES_MIME = 'x-special/gnome-copied-files';
const ESIK = 8;     // sürükleme sayılması için piksel
const CTRL = Clutter.ModifierType.CONTROL_MASK, SHIFT = Clutter.ModifierType.SHIFT_MASK, ALT = Clutter.ModifierType.MOD1_MASK;

const hata = (baslik, e) => {
    if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
        Main.notifyError(baslik, e.message);
};

function dbus(ad, yol, arayuz, islev, arg, baslik, tamam = null) {
    Gio.DBus.session.call(ad, yol, arayuz, islev, arg, null, Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
        try {
            c.call_finish(r);
            tamam?.();
        } catch (e) {
            hata(baslik, e);
        }
    });
}
// kopyala/taşı işini Dosyalar yapar: aynı ad sorusu, ilerleme ve Ctrl+Z onda hazır
const dosyalar = (islev, arg, tamam) => dbus('org.gnome.Nautilus', '/org/gnome/Nautilus/FileOperations2',
    'org.gnome.Nautilus.FileOperations2', islev, arg, cev('Dosya işlemi yapılamadı'), tamam);

function yerOku() {
    try {
        const y = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(YER)[1]));
        return y && typeof y === 'object' ? y : {};
    } catch {
        return {};
    }
}

export class Masaustu {
    constructor() {
        this._dir = Gio.File.new_for_path(GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DESKTOP) ??
            GLib.build_filenamev([GLib.get_home_dir(), 'Desktop']));
        this._items = [];
        this._yer = yerOku();
        this._secim = new Set();        // seçili öğelerin anahtarları
        this._kesik = new Set();
        this._sagTik = new SagTik();
        this._fare = new Gio.Settings({schema_id: 'org.gnome.desktop.peripherals.mouse'});
        this._cancel = new Gio.Cancellable();
        this._layer = new St.Widget({reactive: true, name: 'win11WinMasaustu'});
        Main.layoutManager._backgroundGroup.add_child(this._layer);
        this._layer.connect('button-press-event', (a, ev) => this._bas(ev));
        this._layer.connect('motion-event', (a, ev) => this._surukle(ev));
        this._layer.connect('button-release-event', (a, ev) => this._birak(ev));
        this._layer.connect('key-press-event', (a, ev) => this._tus(ev));
        // Başlat'tan / görev çubuğundan sürüklenen uygulama
        this._layer._delegate = {
            handleDragOver: src => src?.app ? DND.DragMotionResult.COPY_DROP : DND.DragMotionResult.CONTINUE,
            acceptDrop: (src, actor, x, y) => {
                if (!src?.app)
                    return false;
                this.uygEkle(src.app, x, y);
                return true;
            },
        };

        this._ids = [
            [Main.layoutManager, Main.layoutManager.connect('monitors-changed', () => this._diz())],
            [global.display, global.display.connect('workareas-changed', () => this._diz())],
        ];
        this._trash = Gio.File.new_for_uri('trash:///');
        this._mons = [];
        for (const f of [this._dir, this._trash]) {
            try {
                const mon = f.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
                mon.connect('changed', () => this._sonra());
                this._mons.push(mon);
            } catch {}
        }
        this._yukle();
    }

    _sonra() {
        if (this._timer)
            return;
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
            this._timer = 0;
            this._yukle();
            return GLib.SOURCE_REMOVE;
        });
    }

    _yukle() {
        this._trash.query_info_async('trash::item-count', 0, GLib.PRIORITY_LOW, this._cancel, (f, res) => {
            try {
                this._dolu = f.query_info_finish(res).get_attribute_uint32('trash::item-count') > 0;
            } catch {
                this._dolu = false;
            }
            this._listele();
        });
    }

    _listele() {
        if (!this._layer)
            return;
        this._dir.enumerate_children_async(ATTR, 0, GLib.PRIORITY_LOW, this._cancel, (d, res) => {
            const infos = [];
            let tam = false;
            try {
                const en = d.enumerate_children_finish(res);
                let i;
                while ((i = en.next_file(null)))
                    infos.push(i);
                en.close(null);
                tam = true;
            } catch {}
            if (this._layer)
                this._kur(infos.filter(i => !i.get_is_hidden()));
            // dosyası artık olmayanları unut: aynı adla yenisi gelirse görünsün
            if (tam && conf.kaldirilan.length) {
                const var_ = new Set(infos.map(i => i.get_name()));
                const kalan = conf.kaldirilan.filter(k => k.startsWith(':') || var_.has(k));
                if (kalan.length !== conf.kaldirilan.length)
                    confYaz({kaldirilan: kalan});
            }
        });
    }

    _kur(infos) {
        // sürükleme ya da ad yazma sürerken simgeleri yıkma
        if (this._basili || this._adKutu) {
            this._sonra();
            return;
        }
        const ev = Gio.File.new_for_path(GLib.get_home_dir()).get_uri();
        const list = [
            {key: ':bilgisayar', ad: cev('Bu Bilgisayar'), gicon: simge('bilgisayar'), ac: () => acUri(ev)},
            {key: ':cop', ad: cev('Geri Dönüşüm Kutusu'), gicon: simge(this._dolu ? 'cop-dolu' : 'cop-bos'), ac: () => acUri('trash:///')},
        ];
        const files = infos.map(i => {
            const file = this._dir.get_child(i.get_name());
            const o = {
                key: i.get_name(),
                ad: i.get_display_name(), file, gicon: i.get_icon(), klasor: i.get_file_type() === Gio.FileType.DIRECTORY,
                zaman: i.get_modification_date_time()?.to_unix() ?? 0, ac: () => acUri(file.get_uri()),
            };
            const thumb = i.get_attribute_byte_string('thumbnail::path');
            if (o.klasor)
                o.gicon = simge('klasor');
            else if (thumb)
                o.gicon = Gio.FileIcon.new(Gio.File.new_for_path(thumb));
            if (i.get_name().endsWith('.desktop')) {
                const app = GioUnix.DesktopAppInfo.new_from_filename(file.get_path());
                if (app) {
                    o.ad = app.get_name();
                    o.gicon = app.get_icon() ?? o.gicon;
                    o.kisayol = true;
                    // yüklü bir uygulamanın kısayolu: Windows'taki adı ve simgesi
                    o.uyg = Shell.AppSystem.get_default().lookup_app(i.get_name());
                    if (o.uyg) {
                        o.gicon = uygGicon(o.uyg) ?? o.gicon;
                        if (!app.has_key('X-Windows11-Ad'))
                            o.ad = uygAd(o.uyg);
                    }
                    // yalnızca "çalıştırılabilir" işaretli kısayollar çalışır, diğerleri metin olarak açılır
                    if (i.get_attribute_boolean('access::can-execute'))
                        o.ac = () => app.launch([], global.create_app_launch_context(0, -1));
                }
            }
            return o;
        });
        files.sort((a, b) => b.klasor - a.klasor ||
            (conf.sira === 'tarih' ? b.zaman - a.zaman : a.ad.localeCompare(b.ad, dil.kod)));
        for (const it of this._items)
            it.actor.destroy();
        const gizli = new Set(conf.kaldirilan);
        this._items = [...list, ...files].filter(i => !gizli.has(i.key));
        const [px, w, h] = BOYLAR[conf.boy] ?? BOYLAR.orta;
        for (const it of this._items) {
            const b = it.actor = new St.Widget({style_class: 'win-masa-simge', reactive: true, track_hover: true,
                layout_manager: new Clutter.BinLayout(), width: w - 6, height: h - 6, opacity: this._kesik.has(it.key) ? 120 : 255});
            const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-masa-kutu',
                x_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.START});
            const pic = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align: Clutter.ActorAlign.CENTER});
            pic.add_child(new St.Icon({gicon: it.gicon, icon_size: px, fallback_icon_name: 'text-x-generic'}));
            if (it.kisayol) {
                pic.add_child(new St.Icon({gicon: simge('kisayol'), icon_size: Math.max(12, Math.round(px / 3.4)),
                    x_expand: true, y_expand: true,
                    x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.END}));
            }
            v.add_child(pic);
            const lb = it.yazi = new St.Label({text: it.ad, style_class: 'win-masa-ad', width: w - 10, height: 34});
            lb.clutter_text.set({line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR,
                ellipsize: Pango.EllipsizeMode.END, line_alignment: Pango.Alignment.CENTER});
            v.add_child(lb);
            b.add_child(v);
            this._layer.add_child(b);
        }
        const var_ = new Set(this._items.map(i => i.key));
        this._secim = new Set([...this._secim].filter(k => var_.has(k)));
        this._diz();
        this._boya();
        const yeni = this._items.find(i => i.key === this._adBekle);
        if (yeni) {
            this._adBekle = null;
            this._sec([yeni]);
            this._adYaz(yeni);
        }
    }

    // ------------------------------------------------ ızgara
    _izgara() {
        const m = Main.layoutManager.primaryMonitor;
        const wa = Main.layoutManager.getWorkAreaForMonitor(m.index);
        const [, w, h] = BOYLAR[conf.boy] ?? BOYLAR.orta;
        return {m, w, h, x0: wa.x - m.x + 6, y0: wa.y - m.y + 6,
            sat: Math.max(1, Math.floor((wa.height - 12) / h)), sut: Math.max(1, Math.floor((wa.width - 12) / w))};
    }

    _diz() {
        if (!Main.layoutManager.primaryMonitor || !this._layer)
            return;
        const g = this._izgara();
        this._layer.set_position(g.m.x, g.m.y);
        this._layer.set_size(g.m.width, g.m.height);
        const dolu = new Set();
        const koy = (it, c, r) => {
            [it.c, it.r] = [c, r];
            dolu.add(`${c},${r}`);
            it.actor.set_position(g.x0 + c * g.w, g.y0 + r * g.h);
            it.actor.visible = conf.simgeler;
        };
        const kalan = [];
        for (const it of this._items) {
            const y = this._yer[it.key];
            if (Array.isArray(y) && y[0] < g.sut && y[1] < g.sat && !dolu.has(`${y[0]},${y[1]}`))
                koy(it, y[0], y[1]);
            else
                kalan.push(it);
        }
        // yeri olmayanlar ilk boş hücreye; ekran dolduysa kalanlar son sütunda üst üste (ekran dışında ulaşılamazlar)
        const yer = g.sat * g.sut;
        let n = 0;
        for (const it of kalan) {
            while (n < yer && dolu.has(`${Math.floor(n / g.sat)},${n % g.sat}`))
                n++;
            koy(it, Math.min(g.sut - 1, Math.floor(n / g.sat)), n % g.sat);
            if (n >= yer)
                n++;
        }
    }

    _yerYaz() {
        try {
            GLib.mkdir_with_parents(GLib.path_get_dirname(YER), 0o755);
            GLib.file_set_contents(YER, JSON.stringify(this._yer));
        } catch (e) {
            logError(e, 'Windows11: masaüstü yerleri');
        }
    }

    // bütün simgeleri oldukları yere sabitle (biri taşınınca ötekiler kaymasın)
    _yerSabitle() {
        for (const it of this._items)
            this._yer[it.key] = [it.c, it.r];
    }

    _yerSifirla() {
        this._yer = {};
        this._yerYaz();
    }

    _hucre(x, y) {
        const g = this._izgara();
        const s = (v, u) => Math.max(0, Math.min(u - 1, v));
        return [s(Math.floor((x - g.x0) / g.w), g.sut), s(Math.floor((y - g.y0) / g.h), g.sat)];
    }

    // hedefe en yakın boş hücre
    _bosHucre(c, r, dolu) {
        const g = this._izgara();
        let iyi = null, en = Infinity;
        for (let i = 0; i < g.sut; i++) {
            for (let j = 0; j < g.sat; j++) {
                const d = (i - c) ** 2 + (j - r) ** 2;
                if (d < en && !dolu.has(`${i},${j}`))
                    [iyi, en] = [[i, j], d];
            }
        }
        return iyi ?? [c, r];
    }

    // seçili simgeleri dc,dr hücre kaydır
    _tasi(its, dc, dr) {
        const g = this._izgara();
        // grup ekran kenarında ezilmesin: kayma hep birlikte sınırlanır
        dc = Math.max(-Math.min(...its.map(i => i.c)), Math.min(g.sut - 1 - Math.max(...its.map(i => i.c)), dc));
        dr = Math.max(-Math.min(...its.map(i => i.r)), Math.min(g.sat - 1 - Math.max(...its.map(i => i.r)), dr));
        if (!dc && !dr)
            return;
        this._yerSabitle();
        const dolu = new Set(this._items.filter(i => !its.includes(i)).map(i => `${i.c},${i.r}`));
        for (const it of its) {
            const [c, r] = this._bosHucre(it.c + dc, it.r + dr, dolu);
            dolu.add(`${c},${r}`);
            this._yer[it.key] = [c, r];
        }
        this._yerYaz();
        this._diz();
    }

    // ------------------------------------------------ seçim
    _secililer() {
        return this._items.filter(i => this._secim.has(i.key));
    }

    _sec(its) {
        this._secim = new Set(its.map(i => i.key));
        this._boya();
    }

    _boya() {
        for (const it of this._items) {
            const on = this._secim.has(it.key);
            it.actor[on ? 'add_style_class_name' : 'remove_style_class_name']('secili');
        }
    }

    // --------------------------------------------------- fare
    _bulunan(x, y) {
        const a = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
        return [a, a ? this._items.find(i => i.actor === a || i.actor.contains(a)) ?? null : null];
    }

    _odak() {
        // klavye masaüstüne geçsin (Delete, F2, Ctrl+A...)
        global.display.unset_input_focus(global.get_current_time());
        this._layer.grab_key_focus();
    }

    _bas(ev) {
        const [x, y] = ev.get_coords();
        const [alt, it] = this._bulunan(x, y);
        if (this._adKutu) {
            if (alt && this._adKutu.contains(alt))
                return Clutter.EVENT_PROPAGATE;
            this._adBitir(true);
        }
        if (alt !== this._layer && !it)
            return Clutter.EVENT_PROPAGATE;
        this._odak();
        const dugme = ev.get_button(), mod = ev.get_state();
        const ctrl = !!(mod & CTRL), shift = !!(mod & SHIFT);
        this._birakTemizle();
        if (dugme === 3) {
            if (!it) {
                this._sec([]);
                this._menuHucre = this._hucre(x - this._layer.x, y - this._layer.y);
                this._bosMenu(x, y);
            } else {
                if (!this._secim.has(it.key))
                    this._sec([it]);
                this._dosyaMenu(it, x, y);
            }
            return Clutter.EVENT_STOP;
        }
        if (dugme !== 1)
            return Clutter.EVENT_PROPAGATE;
        this._basili = {x, y, it, ctrl, onceki: new Set(this._secim)};
        if (!it) {
            if (!ctrl)
                this._sec([]);
            this._basili.onceki = new Set(this._secim);
            return Clutter.EVENT_STOP;
        }
        const now = GLib.get_monotonic_time() / 1000;
        const cift = !ctrl && !shift && this._son === it.key && now - this._sonZaman < this._fare.get_int('double-click');
        this._son = cift ? null : it.key;
        this._sonZaman = now;
        if (cift) {
            this._basili = null;
            this._sec([it]);
            this._ac(it);
            return Clutter.EVENT_STOP;
        }
        if (shift && this._capa) {
            const a = this._items.find(i => i.key === this._capa) ?? it;
            const [c1, c2] = [Math.min(a.c, it.c), Math.max(a.c, it.c)], [r1, r2] = [Math.min(a.r, it.r), Math.max(a.r, it.r)];
            this._sec(this._items.filter(i => i.c >= c1 && i.c <= c2 && i.r >= r1 && i.r <= r2));
        } else if (ctrl) {
            if (!this._secim.delete(it.key))
                this._secim.add(it.key);
            this._boya();
            this._capa = it.key;
        } else {
            // seçili gruptan birine basıldı: grup sürüklenebilsin, tek seçime bırakınca inilir
            if (!this._secim.has(it.key))
                this._sec([it]);
            this._capa = it.key;
        }
        return Clutter.EVENT_STOP;
    }

    _surukle(ev) {
        const b = this._basili;
        if (!b)
            return Clutter.EVENT_PROPAGATE;
        if (!(ev.get_state() & Clutter.ModifierType.BUTTON1_MASK)) {
            this._birakTemizle();
            return Clutter.EVENT_PROPAGATE;
        }
        const [x, y] = ev.get_coords();
        if (!b.basladi) {
            if (Math.hypot(x - b.x, y - b.y) < ESIK)
                return Clutter.EVENT_STOP;
            b.basladi = true;
            this._son = null;
            if (b.it)
                this._tasimaBasla(b);
            else
                this._layer.add_child(b.bant = new St.Widget({style_class: 'win-masa-bant'}));
        }
        if (b.bant)
            this._bantCiz(b, x - this._layer.x, y - this._layer.y);
        else if (b.golge)
            this._tasimaSur(b, x, y);
        return Clutter.EVENT_STOP;
    }

    _bantCiz(b, x, y) {
        const x0 = b.x - this._layer.x, y0 = b.y - this._layer.y;
        const x1 = Math.min(x, x0), y1 = Math.min(y, y0), x2 = Math.max(x, x0), y2 = Math.max(y, y0);
        b.bant.set_position(x1, y1);
        b.bant.set_size(x2 - x1, y2 - y1);
        const ic = this._items.filter(({actor: a}) =>
            a.visible && a.x < x2 && a.x + a.width > x1 && a.y < y2 && a.y + a.height > y1);
        this._secim = new Set([...b.onceki, ...ic.map(i => i.key)]);
        this._boya();
    }

    _tasimaBasla(b) {
        if (!this._secim.has(b.it.key))
            this._sec([b.it]);
        b.its = this._secililer();
        b.golge = new St.Widget({opacity: 170});
        for (const i of b.its) {
            const k = new Clutter.Clone({source: i.actor});
            k.set_position(i.actor.x, i.actor.y);
            b.golge.add_child(k);
        }
        Main.uiGroup.add_child(b.golge);
        Shell.util_set_hidden_from_pick(b.golge, true);
        b.its.forEach(i => (i.actor.opacity = 90));
        if (b.its.length > 1) {
            b.sayi = new St.Label({text: cev('{0} öğe', b.its.length), style_class: 'win-tooltip'});
            Main.uiGroup.add_child(b.sayi);
            Shell.util_set_hidden_from_pick(b.sayi, true);
        }
    }

    _tasimaSur(b, x, y) {
        b.golge.set_position(this._layer.x + x - b.x, this._layer.y + y - b.y);
        b.sayi?.set_position(Math.round(x + 16), Math.round(y + 20));
        const [alt, it] = this._bulunan(x, y);
        const hedef = it && !b.its.includes(it) && (it.klasor || it.key === ':cop') && b.its.some(i => i.file) ? it : null;
        if (hedef !== b.hedef) {
            b.hedef?.actor.remove_style_class_name('secili');
            hedef?.actor.add_style_class_name('secili');
            b.hedef = hedef;
        }
        b.alan = alt && this._layer.contains(alt) ? 'masa' : alt && Main.panel.contains(alt) ? 'cubuk' : null;
    }

    _birak(ev) {
        const b = this._basili;
        if (!b || ev.get_button() !== 1)
            return Clutter.EVENT_PROPAGATE;
        if (!b.basladi && b.it && !b.ctrl && this._secim.size > 1 && !(ev.get_state() & SHIFT))
            this._sec([b.it]);
        const {its, hedef, alan, golge} = b;
        const [x, y] = ev.get_coords();
        this._birakTemizle();
        if (!golge)
            return Clutter.EVENT_STOP;
        const dosya = its.filter(i => i.file);
        if (hedef?.key === ':cop') {
            this._cope(dosya);
        } else if (hedef) {
            dosyalar('MoveURIs', new GLib.Variant('(assa{sv})', [dosya.map(i => i.file.get_uri()), hedef.file.get_uri(), {}]));
        } else if (alan === 'cubuk') {
            // kısayolu görev çubuğuna bırak = sabitle
            for (const i of its)
                if (i.uyg)
                    AppFavorites.getAppFavorites().addFavorite(i.uyg.get_id());
        } else if (alan === 'masa' && !conf.otoDiz) {
            const g = this._izgara();
            this._tasi(its, Math.round((x - b.x) / g.w), Math.round((y - b.y) / g.h));
        }
        return Clutter.EVENT_STOP;
    }

    // sürükleme / çerçeve artıklarını kaldır
    _birakTemizle() {
        const b = this._basili;
        this._basili = null;
        if (!b)
            return;
        b.bant?.destroy();
        b.golge?.destroy();
        b.sayi?.destroy();
        b.its?.forEach(i => (i.actor.opacity = this._kesik.has(i.key) ? 120 : 255));
        this._boya();
    }

    // --------------------------------------------------- klavye
    _tus(ev) {
        if (this._adKutu)
            return Clutter.EVENT_PROPAGATE;
        const k = ev.get_key_symbol(), mod = ev.get_state(), s = this._secililer();
        if (mod & CTRL) {
            const is = {
                [Clutter.KEY_a]: () => this._sec(this._items.filter(i => i.actor.visible)),
                [Clutter.KEY_c]: () => this._panoya(s, false),
                [Clutter.KEY_x]: () => this._panoya(s, true),
                [Clutter.KEY_v]: () => this._yapistir(),
                [Clutter.KEY_d]: () => this._sil(s),
                [Clutter.KEY_r]: () => this._yukle(),
                [Clutter.KEY_n]: () => mod & SHIFT && this._yeni(cev('Yeni klasör'), '', true),
            }[k >= Clutter.KEY_A && k <= Clutter.KEY_Z ? k + 32 : k];
            is?.();
            return is ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        }
        const dosya = s.filter(i => i.file);
        if (mod & ALT) {
            const sa = SystemActions.getDefault();
            if (k === Clutter.KEY_F4)
                sa.can_power_off && sa.activatePowerOff();      // açık pencere yokken
            else if (k === Clutter.KEY_Return && dosya.length)
                this._ozellikler(dosya);
            else
                return Clutter.EVENT_PROPAGATE;
            return Clutter.EVENT_STOP;
        }
        if (k === Clutter.KEY_Menu || k === Clutter.KEY_F10 && mod & SHIFT) {
            this._menuTusu(s[0]);
            return Clutter.EVENT_STOP;
        }
        const yon = {[Clutter.KEY_Left]: [-1, 0], [Clutter.KEY_Right]: [1, 0], [Clutter.KEY_Up]: [0, -1], [Clutter.KEY_Down]: [0, 1]}[k];
        if (yon) {
            this._okla(yon, !!(mod & SHIFT));
        } else if (k === Clutter.KEY_Escape) {
            if (this._basili)
                this._birakTemizle();
            else
                this._sec([]);
        } else if (k === Clutter.KEY_Return || k === Clutter.KEY_KP_Enter) {
            s.forEach(i => this._ac(i));
        } else if (k === Clutter.KEY_Delete) {
            this._sil(s);
        } else if (k === Clutter.KEY_F2 && s.length === 1 && s[0].file) {
            this._adYaz(s[0]);
        } else if (k === Clutter.KEY_F5) {
            this._yukle();
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _okla([dx, dy], ekle) {
        const bas = this._items.find(i => i.key === this._capa && this._secim.has(i.key)) ?? this._secililer()[0];
        let yeni = this._items[0];
        if (bas) {
            const aday = this._items.filter(i => (i.c - bas.c) * dx + (i.r - bas.r) * dy > 0);
            const uz = i => dx ? Math.abs(i.c - bas.c) + 3 * Math.abs(i.r - bas.r) : Math.abs(i.r - bas.r) + 3 * Math.abs(i.c - bas.c);
            yeni = aday.sort((a, b) => uz(a) - uz(b))[0] ?? bas;
        }
        if (!yeni)
            return;
        this._capa = yeni.key;
        this._sec(ekle ? [...this._secililer(), yeni] : [yeni]);
    }

    // --------------------------------------------------- işler
    _ac(it) {
        try {
            it.ac();
        } catch (e) {
            Main.notifyError(cev('Açılamadı'), e.message);
        }
    }

    // kısayol, uygulamanınkinin değiştirilmemiş kopyası mı
    _kopya(o) {
        try {
            const oku = y => new TextDecoder().decode(GLib.file_get_contents(y)[1]);
            return oku(o.file.get_path()) === oku(o.uyg.get_app_info().get_filename());
        } catch {
            return false;
        }
    }

    // yalnız masaüstünden kaldır
    _sil(its) {
        const gizle = [];
        for (const o of its) {
            if (o.file && o.uyg && !this._kopya(o)) {
                this._cope([o]);        // kullanıcının değiştirdiği kısayol: geri alınabilsin
            } else if (o.file && o.uyg) {
                // yüklü bir uygulamanın kısayolu: uygulama yerinde duruyor, kısayolun saklanacak bir yanı yok
                o.file.delete_async(GLib.PRIORITY_DEFAULT, null, (f, res) => {
                    try {
                        f.delete_finish(res);
                    } catch (e) {
                        hata(cev('Silinemedi'), e);
                    }
                });
            } else {
                gizle.push(o);
            }
        }
        if (!gizle.length)
            return;
        confYaz({kaldirilan: [...new Set([...conf.kaldirilan, ...gizle.map(o => o.key)])]});
        if (gizle.some(o => o.file) && !this._soylendi) {
            this._soylendi = true;
            Main.notify(cev('Masaüstünden kaldırıldı'),
                cev('Dosyan silinmedi, Masaüstü klasöründe duruyor. Geri getirmek için masaüstüne sağ tıkla, Görünüm menüsünü aç.'));
        }
        this._yukle();
    }

    _cope(its) {
        for (const o of its) {
            o.file.trash_async(GLib.PRIORITY_DEFAULT, null, (f, res) => {
                try {
                    f.trash_finish(res);
                } catch (e) {
                    hata(cev('Silinemedi'), e);
                }
            });
        }
    }

    _panoya(its, kes) {
        its = its.filter(i => i.file);
        if (!its.length)
            return;
        const m = `${kes ? 'cut' : 'copy'}\n${its.map(i => i.file.get_uri()).join('\n')}`;
        St.Clipboard.get_default().set_content(St.ClipboardType.CLIPBOARD, KES_MIME, new GLib.Bytes(new TextEncoder().encode(m)));
        this._kesik = new Set(kes ? its.map(i => i.key) : []);
        for (const i of this._items)
            i.actor.opacity = this._kesik.has(i.key) ? 120 : 255;
    }

    _yapistir() {
        const p = St.Clipboard.get_default();
        p.get_content(St.ClipboardType.CLIPBOARD, KES_MIME, (c, bytes) => {
            if (!this._layer || !bytes?.get_size())
                return;
            const [is, ...uri] = new TextDecoder().decode(bytes.get_data()).split('\n').map(s => s.trim()).filter(s => s);
            if (!['cut', 'copy'].includes(is) || !uri.length)
                return;
            const buraya = u => Gio.File.new_for_uri(u).get_parent()?.equal(this._dir);
            const kes = is === 'cut';
            // masaüstünden kesip masaüstüne yapıştırmak bir şey değiştirmez
            const liste = kes ? uri.filter(u => !buraya(u)) : uri;
            // taşıma başlamadıysa (Dosyalar yok, hata verdi) kesilenler panoda kalır, yeniden denenebilir
            const bitti = () => {
                if (kes)
                    p.set_text(St.ClipboardType.CLIPBOARD, '');
                this._kesik.clear();
                if (this._layer)
                    this._items.forEach(i => (i.actor.opacity = 255));
            };
            if (liste.length)
                dosyalar(kes ? 'MoveURIs' : 'CopyURIs', new GLib.Variant('(assa{sv})', [liste, this._dir.get_uri(), {}]), bitti);
            else
                bitti();
        });
    }

    // adı simgenin üstünde değiştir (F2)
    _adYaz(it) {
        this._adBitir(false);
        const e = new St.Entry({style_class: 'win-masa-adkutu', text: it.ad, can_focus: true, width: it.actor.width + 26});
        this._adKutu = e;
        this._adOge = it;
        this._layer.add_child(e);
        e.set_position(Math.max(4, Math.min(this._layer.width - it.actor.width - 30, it.actor.x - 13)), it.actor.y + it.yazi.get_parent().y + it.yazi.y + 2);
        it.yazi.opacity = 0;
        const t = e.clutter_text;
        t.connect('activate', () => this._adBitir(true));
        t.connect('key-press-event', (a, ev) => {
            if (ev.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this._adBitir(false);
            return Clutter.EVENT_STOP;
        });
        global.display.unset_input_focus(global.get_current_time());
        e.grab_key_focus();
        // uzantı dışındaki bölüm seçili gelsin
        const nokta = it.uyg || it.klasor || it.kisayol ? -1 : it.ad.lastIndexOf('.');
        t.set_selection(0, nokta > 0 ? nokta : -1);
        t.connect('key-focus-out', () => this._adKutu === e && this._adBitir(true));
    }

    _adBitir(yaz) {
        const e = this._adKutu, it = this._adOge;
        if (!e)
            return;
        this._adKutu = this._adOge = null;
        const ad = e.get_text().trim();
        it.yazi.opacity = 255;
        e.destroy();
        if (!yaz || !ad || ad === it.ad)
            return;
        try {
            if (it.kisayol) {
                // kısayolun görünen adı dosyanın içindedir
                const k = new GLib.KeyFile(), yol = it.file.get_path();
                k.load_from_file(yol, GLib.KeyFileFlags.KEEP_COMMENTS | GLib.KeyFileFlags.KEEP_TRANSLATIONS);
                for (const a of k.get_keys('Desktop Entry')[0].filter(o => /^Name\[/.test(o)))
                    k.remove_key('Desktop Entry', a);
                k.set_string('Desktop Entry', 'Name', ad);
                // elle verilen ad, uygulamanın bilinen Windows adının önüne geçer
                k.set_boolean('Desktop Entry', 'X-Windows11-Ad', true);
                const kip = it.file.query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777;
                k.save_to_file(yol);
                GLib.chmod(yol, kip);
            } else {
                const yeni = it.file.set_display_name(ad, null).get_basename();
                this._yer[yeni] = [it.c, it.r];
                delete this._yer[it.key];
                this._yerYaz();
                this._secim = new Set([yeni]);
            }
        } catch (err) {
            hata(cev('Adı değiştirilemedi'), err);
        }
        this._sonra();
    }

    // Uygulamalar: Başlat / görev çubuğundan masaüstüne kısayol
    _uygDosya(app) {
        const yol = app.get_app_info()?.get_filename();
        return yol ? this._dir.get_child(GLib.path_get_basename(yol)) : null;
    }

    uygVar(app) {
        return this._uygDosya(app)?.query_exists(null) ?? false;
    }

    uygEkle(app, x = null, y = null) {
        const h = this._uygDosya(app);
        if (!h) {
            Main.notifyError(cev('Eklenemedi'), cev('{0} için kısayol dosyası yok', uygAd(app)));
            return;
        }
        const key = h.get_basename();
        try {
            if (!h.query_exists(null)) {
                GLib.mkdir_with_parents(this._dir.get_path(), 0o755);
                Gio.File.new_for_path(app.get_app_info().get_filename()).copy(h, Gio.FileCopyFlags.NONE, null, null);
                GLib.chmod(h.get_path(), 0o755);
            }
            if (x !== null && !conf.otoDiz) {
                this._yerSabitle();
                const dolu = new Set(this._items.filter(i => i.key !== key).map(i => `${i.c},${i.r}`));
                this._yer[key] = this._bosHucre(...this._hucre(x, y), dolu);
                this._yerYaz();
            }
            if (conf.kaldirilan.includes(key))
                confYaz({kaldirilan: conf.kaldirilan.filter(k => k !== key)});
            this._secim = new Set([key]);
            this._yukle();
        } catch (e) {
            hata(cev('Eklenemedi'), e);
        }
    }

    uygKaldir(app) {
        const h = this._uygDosya(app);
        if (h)
            this._sil([{key: h.get_basename(), file: h, uyg: app}]);
    }

    // --------------------------------------------------- menüler
    _ozellikler(dosya) {
        dbus('org.freedesktop.FileManager1', '/org/freedesktop/FileManager1', 'org.freedesktop.FileManager1', 'ShowItemProperties',
            new GLib.Variant('(ass)', [dosya.map(i => i.file.get_uri()), '']), cev('Özellikler açılamadı'));
    }

    // klavyenin menü tuşu ya da Shift+F10
    _menuTusu(it) {
        if (it) {
            const [x, y] = it.actor.get_transformed_position();
            this._dosyaMenu(it, x + it.actor.width / 2, y + it.actor.height / 2);
        } else {
            const [x, y] = global.get_pointer();
            this._bosMenu(x, y);
        }
    }

    _dosyaMenu(it, x, y) {
        const s = this._secililer(), dosya = s.filter(i => i.file), n = dosya.length;
        const cok = s.length > 1;
        const items = [{ad: cok ? cev('Aç ({0} öğe)', s.length) : cev('Aç'), simge: 'document-open-symbolic', fn: () => s.forEach(i => this._ac(i))}];
        if (!cok && it.key === ':cop' && this._dolu) {
            items.push({ad: cev('Geri Dönüşüm Kutusu’nu boşalt'), simge: 'user-trash-symbolic',
                fn: () => dosyalar('EmptyTrash', new GLib.Variant('(ba{sv})', [true, {}]))});
        }
        if (n) {
            if (!cok && it.uyg) {
                const favs = AppFavorites.getAppFavorites(), id = it.uyg.get_id();
                items.push(favs.isFavorite(id)
                    ? {ad: cev('Görev çubuğundan kaldır'), simge: 'view-pin-symbolic', fn: () => favs.removeFavorite(id)}
                    : {ad: cev('Görev çubuğuna sabitle'), simge: 'view-pin-symbolic', fn: () => favs.addFavorite(id)});
            }
            items.push(
                {ad: cev('Dosya konumunu aç'), simge: 'folder-open-symbolic', fn: () => acUri(this._dir.get_uri())}, null,
                {ad: cev('Kes'), simge: 'edit-cut-symbolic', fn: () => this._panoya(dosya, true)},
                {ad: cev('Kopyala'), simge: 'edit-copy-symbolic', fn: () => this._panoya(dosya, false)}, null);
            if (!cok)
                items.push({ad: cev('Yeniden adlandır'), simge: 'document-edit-symbolic', fn: () => this._sonraAd(it.key)});
            items.push({ad: cok ? cev('Masaüstünden kaldır ({0} öğe)', s.length) : cev('Masaüstünden kaldır'), simge: 'edit-delete-symbolic', fn: () => this._sil(s)});
            if (dosya.some(i => !i.uyg))
                items.push({ad: cev('Çöp kutusuna taşı'), simge: 'user-trash-symbolic', fn: () => this._cope(dosya)});
            items.push(null,
                {ad: cev('Özellikler'), simge: 'document-properties-symbolic', fn: () => this._ozellikler(dosya)});
        } else {
            items.push(null, {ad: cev('Masaüstünden kaldır'), simge: 'edit-delete-symbolic', fn: () => this._sil(s)});
        }
        this._sagTik.ac(x, y, items);
    }

    // menü kapanıp odağı bıraktıktan sonra ad kutusunu aç
    _sonraAd(key) {
        this._adId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
            this._adId = 0;
            const it = this._items.find(i => i.key === key);
            if (it)
                this._adYaz(it);
            return GLib.SOURCE_REMOVE;
        });
    }

    _bosMenu(x, y) {
        const boy = (k, ad) => ({ad, secili: conf.boy === k, fn: () => {
            confYaz({boy: k});
            this._yukle();
        }});
        const sira = (k, ad) => ({ad, secili: conf.sira === k, fn: () => {
            confYaz({sira: k});
            this._yerSifirla();
            this._yukle();
        }});
        const panel = id => () => Shell.AppSystem.get_default().lookup_app(id)?.activate();
        this._sagTik.ac(x, y, [
            {ad: cev('Görünüm'), simge: 'view-grid-symbolic', alt: [
                boy('buyuk', cev('Büyük simgeler')), boy('orta', cev('Orta simgeler')), boy('kucuk', cev('Küçük simgeler')), null,
                {ad: cev('Simgeleri otomatik düzenle'), secili: !!conf.otoDiz, fn: () => {
                    confYaz({otoDiz: !conf.otoDiz});
                    if (conf.otoDiz)
                        this._yerSifirla();
                    this._diz();
                }},
                {ad: cev('Masaüstü simgelerini göster'), secili: conf.simgeler, fn: () => {
                    confYaz({simgeler: !conf.simgeler});
                    this._diz();
                }},
                ...conf.kaldirilan.length ? [null, {ad: cev('Kaldırılan simgeleri geri getir ({0})', conf.kaldirilan.length), fn: () => {
                    confYaz({kaldirilan: []});
                    this._yukle();
                }}] : []]},
            {ad: cev('Sıralama ölçütü'), simge: 'view-sort-descending-symbolic', alt: [sira('ad', cev('Ad')), sira('tarih', cev('Değiştirme tarihi'))]},
            {ad: cev('Yenile'), simge: 'view-refresh-symbolic', fn: () => this._yukle()},
            null,
            {ad: cev('Yapıştır'), simge: 'edit-paste-symbolic', fn: () => this._yapistir()},
            {ad: cev('Tümünü seç'), simge: 'edit-select-all-symbolic', fn: () => this._sec(this._items)},
            null,
            {ad: cev('Uygulama ekle…'), simge: 'view-app-grid-symbolic', fn: () => this.uygSec?.()},
            {ad: cev('Yeni'), simge: 'list-add-symbolic', alt: [
                {ad: cev('Klasör'), fn: () => this._yeni(cev('Yeni klasör'), '', true)},
                {ad: cev('Metin Belgesi'), fn: () => this._yeni(cev('Yeni Metin Belgesi'), '.txt', false)}]},
            null,
            {ad: cev('Görüntü ayarları'), simge: 'video-display-symbolic', fn: panel('gnome-display-panel.desktop')},
            {ad: cev('Kişiselleştir'), simge: 'preferences-desktop-wallpaper-symbolic', fn: panel('gnome-background-panel.desktop')},
            null,
            {ad: cev("Terminal'de aç"), simge: 'utilities-terminal-symbolic',
                fn: () => terminalAc(this._dir.get_path())},
        ]);
    }

    _yeni(ad, uz, klasor) {
        for (let n = 1; n < 100; n++) {
            const f = this._dir.get_child(n === 1 ? ad + uz : `${ad} (${n})${uz}`);
            try {
                if (klasor)
                    f.make_directory(null);
                else
                    f.create(Gio.FileCreateFlags.NONE, null).close(null);
                if (this._menuHucre && !conf.otoDiz) {
                    this._yerSabitle();
                    this._yer[f.get_basename()] = this._bosHucre(...this._menuHucre, new Set(this._items.map(i => `${i.c},${i.r}`)));
                    this._yerYaz();
                }
                this._adBekle = f.get_basename();
                this._sonra();
                return;
            } catch (e) {
                if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) {
                    Main.notifyError(cev('Oluşturulamadı'), e.message);
                    return;
                }
            }
        }
    }

    get menuAcik() {
        return this._sagTik.acik;
    }

    destroy() {
        this._adBitir(false);
        this._birakTemizle();
        this._cancel.cancel();
        if (this._timer)
            GLib.source_remove(this._timer);
        if (this._adId)
            GLib.source_remove(this._adId);
        for (const m of this._mons)
            m.cancel();
        for (const [o, id] of this._ids)
            o.disconnect(id);
        this._sagTik.destroy();
        this._layer.destroy();
        this._layer = null;
    }
}
