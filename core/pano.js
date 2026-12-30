// Windows 11 widget paneli (Super+W ya da çubuğun en solundaki düğme): soldan kayar.
// Hava (GNOME Hava Durumu'nda seçili konum varsa), sistem durumu, yapılacaklar, son dosyalar.
// İnternete kendisi çıkmaz; hava bilgisi GNOME'un kendi hava istemcisinden okunur.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GWeather from 'gi://GWeather';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {cev, ondalik, saatYaz, uzunTarih, yuzde} from './dil.js';
import {gorevYoneticisi, uygAc} from './win-ortak.js';

const V = Clutter.Orientation.VERTICAL;
const ORTA = Clutter.ActorAlign.CENTER;
const YAPILACAK = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'yapilacaklar.json']);

function oku(yol) {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(yol)[1]);
    } catch {
        return '';
    }
}

const havaIstemci = () => Main.panel.statusArea.dateMenu?._weatherItem?._weatherClient ?? null;

// {derece, simge, yer} ya da null
export function hava() {
    try {
        const h = havaIstemci();
        if (!h?.available || !h.hasLocation || h.loading || !h.info?.is_valid())
            return null;
        const [ok, d] = h.info.get_value_temp(GWeather.TemperatureUnit.DEFAULT);
        return {
            derece: ok ? `${Math.round(d)}°` : h.info.get_temp_summary(), simge: h.info.get_symbolic_icon_name(),
            yer: h.info.get_location()?.get_name() ?? '',
        };
    } catch (e) {
        logError(e, 'Windows11: hava');
        return null;
    }
}

export function panoSinifi(Modal, {recentFiles, relTime, launchUri}) {
    return class Pano extends Modal {
        constructor(win) {
            super('win-pano');
            this._win = win;
            const ust = new St.BoxLayout({style_class: 'win-pano-ust', x_expand: true});
            this._saat = new St.Label({style_class: 'win-pano-saat', y_align: ORTA});
            this._tarih = new St.Label({style_class: 'win-pano-tarih', y_align: ORTA, x_expand: true});
            ust.add_child(this._saat);
            ust.add_child(this._tarih);
            this.box.add_child(ust);
            const sv = new St.ScrollView({x_expand: true, y_expand: true, overlay_scrollbars: true,
                hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
            const ikili = new St.BoxLayout({style_class: 'win-pano-ikili', x_expand: true});
            sv.set_child(new St.BoxLayout({orientation: V}));
            sv.get_child().add_child(ikili);
            this.box.add_child(sv);
            this._sol = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true});
            this._sag = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true});
            ikili.add_child(this._sol);
            ikili.add_child(this._sag);

            this._hava = this._kart(this._sol, cev('Hava durumu'), 'weather-few-clouds-symbolic');
            this._sistem = this._kart(this._sol, cev('Sistem'), 'computer-symbolic');
            this._olc = {};
            for (const [k, ad] of [['cpu', cev('İşlemci')], ['ram', cev('Bellek')], ['disk', cev('Disk')], ['pil', cev('Pil')]]) {
                const s = new St.BoxLayout({orientation: V, style_class: 'win-pano-olcum', x_expand: true});
                const b = new St.BoxLayout({x_expand: true});
                b.add_child(new St.Label({text: ad, x_expand: true}));
                const deger = new St.Label({style_class: 'win-pano-deger'});
                b.add_child(deger);
                s.add_child(b);
                const cubuk = new St.Widget({style_class: 'win-pano-cubuk', x_expand: true, width: 240});
                const dolu = new St.Widget({style_class: 'win-pano-dolu'});
                cubuk.add_child(dolu);
                s.add_child(cubuk);
                this._sistem.add_child(s);
                this._olc[k] = {deger, dolu, s};
            }
            const gy = new St.Button({style_class: 'win-start-more', label: cev('Görev Yöneticisi'), x_align: Clutter.ActorAlign.START, can_focus: true});
            gy.connect('clicked', () => {
                this.close();
                gorevYoneticisi();
            });
            this._sistem.add_child(gy);

            this._yap = this._kart(this._sag, cev('Yapılacaklar'), 'checkbox-checked-symbolic');
            this._giris = new St.Entry({style_class: 'win-pano-giris', hint_text: cev('Görev ekle'), can_focus: true, x_expand: true});
            this._giris.clutter_text.connect('activate', () => {
                const t = this._giris.get_text().trim();
                if (!t)
                    return;
                this._giris.set_text('');
                this._yapYaz([...this._yapOku(), {ad: t, bitti: false}]);
            });
            this._yap.add_child(this._giris);
            this._yapListe = new St.BoxLayout({orientation: V, x_expand: true});
            this._yap.add_child(this._yapListe);

            // şehir seçilince ya da hava bilgisi gelince açık panel yenilenir
            this._istemci = havaIstemci();
            this._havaId = this._istemci?.connect('changed', () => this.isOpen && this._dene(this._havaDoldur)) ?? 0;

            this._dosya = this._kart(this._sag, cev('Son dosyalar'), 'document-open-recent-symbolic');
            this._dosyaListe = new St.BoxLayout({orientation: V, x_expand: true});
            this._dosya.add_child(this._dosyaListe);
        }

        _kart(kutu, ad, simge) {
            const k = new St.BoxLayout({orientation: V, style_class: 'win-pano-kart', x_expand: true});
            const b = new St.BoxLayout({style_class: 'win-pano-kart-ust'});
            b.add_child(new St.Icon({icon_name: simge, icon_size: 16, y_align: ORTA}));
            b.add_child(new St.Label({text: ad, y_align: ORTA}));
            k.add_child(b);
            kutu.add_child(k);
            return k;
        }

        // bir bölüm doldurulamazsa panel yine de açılır
        _dene(fn) {
            try {
                fn.call(this);
            } catch (e) {
                logError(e, 'Windows11: widget paneli');
            }
        }

        _dosyaDoldur() {
            this._dosyaListe.destroy_all_children();
            const ds = recentFiles(5);
            if (!ds.length)
                this._dosyaListe.add_child(new St.Label({text: cev('Son açılan dosya yok'), style_class: 'win-row-sub win-empty'}));
            for (const f of ds) {
                this._dosyaListe.add_child(this._win.start._row(f.gicon, f.name, relTime(f.time), () => {
                    this.close();
                    launchUri(f.uri);
                }));
            }
        }

        _yapOku() {
            try {
                const l = JSON.parse(oku(YAPILACAK));
                return Array.isArray(l) ? l : [];
            } catch {
                return [];
            }
        }

        _yapYaz(l) {
            GLib.mkdir_with_parents(GLib.path_get_dirname(YAPILACAK), 0o755);
            GLib.file_set_contents(YAPILACAK, JSON.stringify(l));
            this._yapDoldur();
        }

        _yapDoldur() {
            this._yapListe.destroy_all_children();
            const l = this._yapOku();
            if (!l.length)
                this._yapListe.add_child(new St.Label({text: cev('Liste boş'), style_class: 'win-row-sub win-empty'}));
            l.forEach((g, i) => {
                const s = new St.BoxLayout({x_expand: true, style_class: 'win-pano-gorev'});
                const b = new St.Button({style_class: 'win-app-row', can_focus: true, x_expand: true});
                const h = new St.BoxLayout({style_class: 'win-pano-kart-ust', x_expand: true});
                h.add_child(new St.Icon({icon_name: g.bitti ? 'checkbox-checked-symbolic' : 'checkbox-symbolic', icon_size: 16}));
                const t = new St.Label({text: g.ad, x_expand: true, y_align: ORTA, opacity: g.bitti ? 130 : 255});
                t.clutter_text.set({line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR, ellipsize: Pango.EllipsizeMode.NONE});
                h.add_child(t);
                b.set_child(h);
                b.connect('clicked', () => this._yapYaz(this._yapOku().map((o, j) => j === i ? {...o, bitti: !o.bitti} : o)));
                const x = new St.Button({style_class: 'win-oniz-kapat', can_focus: true, y_align: ORTA,
                    child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 12})});
                x.connect('clicked', () => this._yapYaz(this._yapOku().filter((o, j) => j !== i)));
                s.add_child(b);
                s.add_child(x);
                this._yapListe.add_child(s);
            });
        }

        _havaDoldur() {
            this._havaIc?.destroy();
            const ic = this._havaIc = new St.BoxLayout({orientation: V, x_expand: true, style_class: 'win-pano-sutun'});
            this._hava.add_child(ic);
            const h = hava();
            if (h) {
                const b = new St.BoxLayout({style_class: 'win-row-box'});
                b.add_child(new St.Icon({icon_name: h.simge, icon_size: 44}));
                b.add_child(new St.Label({text: h.derece, style_class: 'win-pano-derece', y_align: ORTA}));
                ic.add_child(b);
                ic.add_child(new St.Label({text: h.yer, style_class: 'win-row-sub'}));
            } else {
                const secili = havaIstemci()?.hasLocation;
                const t = new St.Label({style_class: 'win-row-sub',
                    text: secili ? cev('Hava bilgisi alınıyor ya da şu an ulaşılamıyor.') : cev('Konum seçilmemiş. Hava Durumu uygulamasında şehrini seçince burada ve görev çubuğunda görünür.')});
                t.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
                ic.add_child(t);
            }
            const d = new St.Button({style_class: 'win-start-more', label: h ? cev('Tahmini aç') : cev('Hava Durumu'), x_align: Clutter.ActorAlign.START, can_focus: true});
            d.connect('clicked', () => {
                this.close();
                uygAc(['org.gnome.Weather.desktop'], 'Hava Durumu');
            });
            ic.add_child(d);
        }

        _olcum(k, oran, yazi) {
            const o = this._olc[k];
            o.deger.text = yazi;
            o.dolu.ease({width: Math.round(240 * Math.max(0, Math.min(1, oran))), duration: 300, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        }

        _sistemOlc() {
            const c = oku('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
            const top = c.reduce((a, b) => a + b, 0), bos = c[3] + c[4];
            if (this._cpu) {
                const dt = top - this._cpu[0], db = bos - this._cpu[1];
                if (dt > 0)
                    this._olcum('cpu', 1 - db / dt, yuzde(100 * (1 - db / dt)));
            } else {
                this._olcum('cpu', 0, '…');
            }
            this._cpu = [top, bos];
            const m = oku('/proc/meminfo');
            const al = k => Number(m.match(new RegExp(`${k}:\\s+(\\d+)`))?.[1] ?? 0) / 1048576;
            const T = al('MemTotal'), K = T - al('MemAvailable');
            this._olcum('ram', T ? K / T : 0, `${ondalik(K)} / ${ondalik(T)} GB`);
        }

        _yavas() {
            this._saat.text = saatYaz(GLib.DateTime.new_now_local());
            this._tarih.text = uzunTarih(new Date());
            Gio.File.new_for_path(GLib.get_home_dir()).query_filesystem_info_async('filesystem::size,filesystem::free', 0, null, (f, r) => {
                try {
                    const i = f.query_filesystem_info_finish(r);
                    const T = i.get_attribute_uint64('filesystem::size'), B = i.get_attribute_uint64('filesystem::free');
                    if (!this._bitti)
                        this._olcum('disk', 1 - B / T, cev('{0} GB boş', Math.round(B / 1e9)));
                } catch {}
            });
            const pil = Main.panel.statusArea.quickSettings?._system?._systemItem?._powerToggle?._proxy;
            this._olc.pil.s.visible = !!pil?.IsPresent;
            if (pil?.IsPresent)
                this._olcum('pil', pil.Percentage / 100, `${yuzde(pil.Percentage)}${pil.State === 1 ? ` · ${cev('şarj oluyor')}` : ''}`);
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
            this._dene(() => havaIstemci()?.update());
            this._dene(this._havaDoldur);
            this._dene(this._yapDoldur);
            this._dene(this._dosyaDoldur);
            if (!super.open())
                return false;
            const m = this._monitor(), ph = Main.layoutManager.panelBox.height;
            const w = Math.min(640, m.width - 24), h = Math.min(760, m.height - ph - 24);
            this.box.set_size(w, h);
            this.box.set_position(12, m.height - ph - h - 12);
            this.box.remove_all_transitions();
            this.box.opacity = 0;
            this.box.translation_y = 0;
            this.box.translation_x = -80;
            this.box.ease({opacity: 255, translation_x: 0, duration: 260, mode: Clutter.AnimationMode.EASE_OUT_EXPO});
            this.root.grab_key_focus();
            this._cpu = null;
            this._dene(this._yavas);
            this._dene(this._sistemOlc);
            this._zaman = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
                this._sistemOlc();
                return GLib.SOURCE_CONTINUE;
            });
            return true;
        }

        _dur() {
            if (this._zaman)
                GLib.source_remove(this._zaman);
            this._zaman = 0;
        }

        close() {
            this._dur();
            super.close();
        }

        destroy() {
            this._bitti = true;
            this._dur();
            if (this._havaId)
                this._istemci.disconnect(this._havaId);
            this._havaId = 0;
            super.destroy();
        }
    };
}

// görev çubuğunun en solundaki düğme: hava varsa derece, yoksa yalnız simge
export class PanoDugme {
    constructor(pano) {
        this._ic = new St.Icon({icon_name: 'weather-few-clouds-symbolic', icon_size: 20, y_align: ORTA});
        this._yazi = new St.Label({y_align: ORTA, style_class: 'win-pano-dugme-yazi', visible: false});
        const b = new St.BoxLayout({style_class: 'win-pano-kart-ust', y_align: ORTA});
        b.add_child(this._ic);
        b.add_child(this._yazi);
        this.actor = new St.Button({style_class: 'panel-button win-pano-dugme', can_focus: true, child: b});
        this.actor.connect('clicked', () => pano.toggle());
        this._h = havaIstemci();
        this._id = this._h?.connect('changed', () => this._yaz()) ?? 0;
        this._yaz();
    }

    _yaz() {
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
