// Pencere yaslama: yerleşim şablonları (Super+Z, üst kenara sürükleme, büyüt düğmesinin üstünde bekleme),
// kalan boşluğa pencere önerme, birlikte yaslanan pencerelerin grubu ve sallayınca ötekileri küçültme.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf, mod, uygSimge} from './win-ortak.js';
import {ekler, kalinlik} from './cubuk.js';
import {cev} from './dil.js';

const AM = Clutter.AnimationMode, V = Clutter.Orientation.VERTICAL, ORTA = Clutter.ActorAlign.CENTER;
const SABLONLAR = [
    [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
    [[0, 0, 0.66, 1], [0.66, 0, 0.34, 1]],
    [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]],
    [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
    [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
];

const normal = w => w.get_window_type() === Meta.WindowType.NORMAL && !w.skip_taskbar;
const buyuk = w => (w.get_maximize_flags ? w.get_maximize_flags() : w.get_maximized());
const ayni = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.02);
const cakisir = (a, b) => a[0] < b[0] + b[2] - 0.02 && b[0] < a[0] + a[2] - 0.02 && a[1] < b[1] + b[3] - 0.02 && b[1] < a[1] + a[3] - 0.02;

// pencereyi çalışma alanının [x, y, en, boy] parçasına koy
export function placeWindow(w, z, etkin = true) {
    const wa = Main.layoutManager.getWorkAreaForMonitor(w.get_monitor());
    if (w.is_fullscreen())
        w.unmake_fullscreen();
    if (buyuk(w))
        w.get_maximize_flags ? w.unmaximize() : w.unmaximize(Meta.MaximizeFlags.BOTH);
    const x = Math.round(wa.x + z[0] * wa.width), y = Math.round(wa.y + z[1] * wa.height);
    const ww = Math.round(z[2] * wa.width), hh = Math.round(z[3] * wa.height);
    // büyütmeden çıkış animasyonu bitince yerine otursun
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 30, () => {
        if (w.get_compositor_private())      // bu arada kapanmadıysa
            w.move_resize_frame(true, x, y, ww, hh);
        return GLib.SOURCE_REMOVE;
    });
    if (etkin)
        Main.activateWindow(w);
}

// pencerenin (gölgesiz) küçük kopyası; k = ölçek
export function kopya(w, k) {
    const f = w.get_frame_rect(), b = w.get_buffer_rect();
    const kes = new St.Widget({clip_to_allocation: true, width: Math.max(1, Math.round(f.width * k)), height: Math.max(1, Math.round(f.height * k))});
    const klon = new Clutter.Clone({source: w.get_compositor_private()});
    klon.set_size(b.width * k, b.height * k);
    klon.set_position((b.x - f.x) * k, (b.y - f.y) * k);
    kes.add_child(klon);
    return kes;
}

// yerleşim kartları: her bölge için pick(bölge, şablon) çağrılır; [düğme, bölge, şablon] döndürür
function snapKartlari(box, pick) {
    const CW = 104, CH = 66, G = 3;
    const zones = [];
    for (const layout of SABLONLAR) {
        const card = new St.Widget({style_class: 'win-snap-card', width: CW + 2 * 6, height: CH + 2 * 6});
        for (const z of layout) {
            const b = new St.Button({style_class: 'win-snap-zone', can_focus: true, reactive: true});
            // bölgeler arasında G piksel boşluk; kart kenarına değen tarafta boşluk yok
            const x0 = z[0] * CW + (z[0] > 0 ? G / 2 : 0);
            const x1 = (z[0] + z[2]) * CW - (z[0] + z[2] < 0.999 ? G / 2 : 0);
            const y0 = z[1] * CH + (z[1] > 0 ? G / 2 : 0);
            const y1 = (z[1] + z[3]) * CH - (z[1] + z[3] < 0.999 ? G / 2 : 0);
            b.set_position(6 + Math.round(x0), 6 + Math.round(y0));
            b.set_size(Math.round(x1 - x0), Math.round(y1 - y0));
            b.connect('clicked', () => pick(z, layout));
            card.add_child(b);
            zones.push([b, z, layout]);
        }
        box.add_child(card);
    }
    return zones;
}

// Pencere sürüklenirken ekranın üstünden inen yerleşim çubuğu (Windows 11'deki gibi)
class SnapCubugu {
    constructor() {
        this.box = new St.BoxLayout({style_class: 'win-snap', visible: false});
        this._zones = snapKartlari(this.box, () => {});
        Main.layoutManager.addTopChrome(this.box);
    }

    bak(px, py) {
        const m = Main.layoutManager.monitors.find(o => px >= o.x && px < o.x + o.width && py >= o.y && py < o.y + o.height);
        if (!m)
            return;
        const b = this.box;
        const acik = this._acik;
        const ust = conf.yan === 'ust' && (m === Main.layoutManager.primaryMonitor || ekler.has(m.index)) ? kalinlik() : 0;
        if (!acik && py < m.y + 12) {
            const [, bw] = b.get_preferred_width(-1);
            b.set_position(Math.round(m.x + (m.width - bw) / 2), m.y + ust + 8);
            b.remove_all_transitions();
            b.show();
            b.opacity = 0;
            b.translation_y = -90;
            b.ease({opacity: 255, translation_y: 0, duration: 200, mode: AM.EASE_OUT_QUINT});
            this._acik = true;
        } else if (acik && py > b.y + b.height + 50) {
            this._gizle();
        }
        this.secili = null;
        for (const [d, z, sablon] of this._zones) {
            const [x, y] = d.get_transformed_position();
            const on = this._acik && px >= x && px < x + d.width && py >= y && py < y + d.height;
            d[on ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('hover');
            if (on)
                this.secili = [z, sablon];
        }
    }

    _gizle() {
        this._acik = false;
        this.box.remove_all_transitions();
        this.box.ease({opacity: 0, translation_y: -40, duration: 120, onStopped: () => !this._acik && this.box.hide()});
    }

    // sürükleme bitti: üstünde bırakılan [bölge, şablon]
    bitir() {
        const s = this.secili;
        this.secili = null;
        if (this._acik)
            this._gizle();
        return s;
    }

    destroy() {
        this.box.destroy();
    }
}

export const yaslaSiniflari = Modal => {
    // Super+Z
    class SnapLayouts extends Modal {
        constructor(yasla) {
            super('win-snap');
            this.box.orientation = Clutter.Orientation.HORIZONTAL;
            snapKartlari(this.box, (z, sablon) => {
                const w = this._window;
                this.close();
                if (w)
                    yasla.koy(w, z, sablon);
            });
        }

        _monitor() {
            return Main.layoutManager.monitors[this._window?.get_monitor()] ?? super._monitor();
        }

        show() {
            const w = global.display.focus_window;
            if (!w || w.get_window_type() !== Meta.WindowType.NORMAL)
                return;
            this._window = w;
            if (!super.open())
                return;
            const m = this._monitor();
            const f = w.get_frame_rect();
            const [, bw] = this.box.get_preferred_width(-1);
            const x = Math.max(8, Math.min(m.width - bw - 8, f.x - m.x + f.width / 2 - bw / 2));
            const y = Math.max(8, f.y - m.y + 12);
            this.box.set_position(Math.round(x), Math.round(y));
            this.box.opacity = 0;
            this.box.translation_y = -10;
            this.box.ease({opacity: 255, translation_y: 0, duration: 180, mode: AM.EASE_OUT_QUAD});
        }
    }

    // Yaslama yardımı: boş kalan yerde öteki pencereler; birine basınca oraya oturur
    class Yardim extends Modal {
        constructor(yasla) {
            super('win-yardim');
            this._yasla = yasla;
        }

        _monitor() {
            return Main.layoutManager.monitors[this._ekran] ?? super._monitor();
        }

        oner(ekran, bosluklar, pencereler) {
            this._ekran = ekran;
            this._bos = bosluklar;
            this._p = pencereler;
            if (!this.isOpen && !super.open())
                return;
            this._doldur();
        }

        _doldur() {
            const m = this._monitor(), wa = Main.layoutManager.getWorkAreaForMonitor(this._ekran), z = this._bos[0], ara = 10;
            const W = Math.round(z[2] * wa.width) - 2 * ara, H = Math.round(z[3] * wa.height) - 2 * ara;
            const b = this.box;
            b.destroy_all_children();
            b.set_position(Math.round(wa.x - m.x + z[0] * wa.width) + ara, Math.round(wa.y - m.y + z[1] * wa.height) + ara);
            b.set_size(W, H);
            b.remove_all_transitions();
            const p = this._p.slice(0, 9), n = p.length;
            // en iyi sütun sayısı: küçük resimler en büyük hangi dizilimde olur
            let en = [0, 1];
            for (let s = 1; s <= Math.min(3, n); s++) {
                const h = Math.min((W - 40) / s / 1.6, (H - 40) / Math.ceil(n / s) - 44);
                if (h > en[0])
                    en = [h, s];
            }
            const kh = Math.max(40, Math.min(180, en[0] - 12)), kw = Math.min(Math.round(kh * 1.5), Math.floor((W - 40) / en[1]) - 34);
            b.add_child(new St.Widget({y_expand: true}));
            let satir = null, ilk = null;
            p.forEach((w, i) => {
                if (i % en[1] === 0) {
                    satir = new St.BoxLayout({style_class: 'win-yardim-satir', x_align: ORTA, x_expand: true});
                    b.add_child(satir);
                }
                const k = this._kart(w, kw, kh);
                ilk ??= k;
                satir.add_child(k);
            });
            b.add_child(new St.Widget({y_expand: true}));
            b.set({opacity: 0, translation_y: 0});
            b.set_pivot_point(0.5, 0.5);
            b.set_scale(0.94, 0.94);
            b.ease({opacity: 255, scale_x: 1, scale_y: 1, duration: 200, mode: AM.EASE_OUT_QUINT});
            ilk?.grab_key_focus();
        }

        _kart(w, W, H) {
            const app = Shell.WindowTracker.get_default().get_window_app(w);
            const kart = new St.Button({style_class: 'win-oniz-kart', can_focus: true, width: W + 20, accessible_name: w.get_title() ?? ''});
            const v = new St.BoxLayout({orientation: V, style_class: 'win-oniz-ic'});
            const ust = new St.BoxLayout({style_class: 'win-oniz-ust', height: 24});
            if (app)
                ust.add_child(uygSimge(app, 16));
            const ad = new St.Label({text: w.get_title() ?? '', x_expand: true, y_align: ORTA});
            ad.clutter_text.ellipsize = 3;
            ust.add_child(ad);
            v.add_child(ust);
            const f = w.get_frame_rect(), s = Math.min(W / Math.max(1, f.width), H / Math.max(1, f.height), 1);
            const alan = new St.Widget({width: W, height: H}), k = kopya(w, s);
            k.set_position(Math.round((W - k.width) / 2), Math.round((H - k.height) / 2));
            alan.add_child(k);
            v.add_child(alan);
            kart.set_child(v);
            kart.connect('clicked', () => this._sec(w));
            return kart;
        }

        _sec(w) {
            const z = this._bos.shift();
            this._p = this._p.filter(o => o !== w && o.get_compositor_private());
            const m = this._ekran;
            const surer = this._bos.length && this._p.length;
            if (!surer)
                this.close();
            if (w.get_compositor_private())
                this._yasla.yerlestir(w, z, m, !surer);
            if (surer)
                this._doldur();
        }

        _key(ev) {
            const yon = {[Clutter.KEY_Left]: St.DirectionType.LEFT, [Clutter.KEY_Right]: St.DirectionType.RIGHT,
                [Clutter.KEY_Up]: St.DirectionType.UP, [Clutter.KEY_Down]: St.DirectionType.DOWN}[ev.get_key_symbol()];
            if (yon === undefined)
                return super._key(ev);
            this.box.navigate_focus(global.stage.key_focus, yon, false);
            return Clutter.EVENT_STOP;
        }

        _kapanis() {
            return {};
        }
    }
    return {SnapLayouts, Yardim};
};

export class Yaslama {
    constructor(Modal) {
        const {SnapLayouts, Yardim} = yaslaSiniflari(Modal);
        this.snap = new SnapLayouts(this);
        this.yardim = new Yardim(this);
        this._cubuk = mod.on ? null : new SnapCubugu();     // Windows 10'da yok
        this._yer = new Map();              // pencere → {z, m, ws}
        this.gruplar = [];                  // {m, ws, uye: [[pencere, bölge]…]}
        this._idler = new Set();
        const d = global.display, wm = global.window_manager;
        this._ids = [
            [d, d.connect('grab-op-begin', (o, w, op) => {
                if ((op & ~Meta.GrabOp.WINDOW_FLAG_UNCONSTRAINED) === Meta.GrabOp.MOVING && w?.get_window_type() === Meta.WindowType.NORMAL)
                    this._basla(w);
            })],
            [d, d.connect('grab-op-end', () => this._bitir())],
            // GNOME'un kendi yaslaması (kenara sürükleme, Super+sol/sağ) ve ekranı kaplama
            [wm, wm.connect('size-change', (o, a) => this._sonra(260, () => this._bak(a.meta_window)))],
        ];
        this._izle = mod.on ? null : fareIzle((x, y) => this._fare(x, y));
    }

    _sonra(ms, fn) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._idler.delete(id);
            fn();
            return GLib.SOURCE_REMOVE;
        });
        this._idler.add(id);
        return id;
    }

    // ------------------------------------------------ yerleştirme, öneri, grup
    // şablondan seçilen bölge: ötekiler boş kalır
    koy(w, z, sablon = null) {
        this.yerlestir(w, z, w.get_monitor(), true, (sablon ?? []).filter(o => !ayni(o, z)));
    }

    yerlestir(w, z, m, etkin = true, bos = []) {
        if (w.minimized)
            w.unminimize();
        if (w.get_monitor() !== m)
            w.move_to_monitor(m);
        placeWindow(w, z, etkin);
        this._kaydet(w, z, m);
        if (bos.length)
            this._sonra(280, () => this._oner(w, m, bos));
    }

    _kaydet(w, z, m) {
        const ws = w.get_workspace();
        for (const [o, k] of this._yer)
            if (o !== w && k.m === m && k.ws === ws && cakisir(k.z, z))
                this._yer.delete(o);
        if (!this._yer.has(w))
            w.connectObject('unmanaged', () => this._unut(w), this.yardim.root);
        this._yer.set(w, {z, m, ws});
        const uye = [...this._yer].filter(([o, k]) => k.m === m && k.ws === ws && !o.minimized).map(([o, k]) => [o, k.z]);
        if (uye.length > 1 && uye.reduce((t, [, b]) => t + b[2] * b[3], 0) > 0.98) {
            this.gruplar = this.gruplar.filter(g => !g.uye.some(([o]) => uye.some(([p]) => p === o)));
            this.gruplar.push({m, ws, uye});
        }
    }

    // pencere yerinden oynadı ya da kapandı: grubu dağılır
    _unut(w) {
        if (this._yer.delete(w))
            w.disconnectObject(this.yardim.root);
        this.gruplar = this.gruplar.filter(g => !g.uye.some(([o]) => o === w));
    }

    _bak(w) {
        if (!w?.get_compositor_private() || !normal(w) || w.minimized)
            return;
        const f = buyuk(w);
        if (f === Meta.MaximizeFlags.BOTH) {
            this._unut(w);
            return;
        }
        if (f !== Meta.MaximizeFlags.VERTICAL)
            return;
        const m = w.get_monitor(), a = Main.layoutManager.getWorkAreaForMonitor(m), r = w.get_frame_rect();
        const z = [(r.x - a.x) / a.width, 0, r.width / a.width, 1];
        const sol = Math.abs(z[0]) < 0.02, sag = Math.abs(z[0] + z[2] - 1) < 0.02;
        // boydan uzatılmış olağan pencere değil, yana yaslanmış
        if (sol === sag || z[2] < 0.2 || z[2] > 0.8)
            return;
        const eski = this._yer.get(w);
        if (eski && eski.m === m && ayni(eski.z, z))
            return;
        this._kaydet(w, z, m);
        this._oner(w, m, [sol ? [z[2], 0, 1 - z[2], 1] : [0, 0, z[0], 1]]);
    }

    _oner(w, m, bos) {
        if (conf.yaslaYardim === false || !w.get_compositor_private() || !w.has_focus() || Main.actionMode !== Shell.ActionMode.NORMAL)
            return;
        const ws = w.get_workspace(), orada = [...this._yer].filter(([o, k]) => o !== w && k.m === m && k.ws === ws && !o.minimized);
        const kalan = bos.filter(z => !orada.some(([, k]) => cakisir(k.z, z)));
        const p = global.display.get_tab_list(Meta.TabList.NORMAL, ws)
            .filter(o => o !== w && normal(o) && o.allows_resize() && !orada.some(([q]) => q === o));
        if (kalan.length && p.length)
            this.yardim.oner(m, kalan, p);
    }

    // bu pencerelerin içinde olduğu gruplar
    grubu(pencereler) {
        return this.gruplar.filter(g => g.uye.some(([w]) => pencereler.includes(w)));
    }

    grupAc(g) {
        g.ws?.activate?.(global.get_current_time());
        g.uye.forEach(([w, z], i) => this.yerlestir(w, z, g.m, i === g.uye.length - 1));
    }

    // ------------------------------------------------ sürükleme: üst şerit ve sallama
    _basla(w) {
        this._dur();
        this._unut(w);
        this._w = w;
        this._uc = null;
        this._donus = [];
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
            const [x, y] = global.get_pointer();
            this._cubuk?.bak(x, y);
            this._salla(x);
            return GLib.SOURCE_CONTINUE;
        });
    }

    // sağa sola hızlı gidip gelme: bir saniyede en az dört dönüş
    _salla(x) {
        if (conf.salla === false)
            return;
        const s = this._uc ??= {x, yon: 0};
        if (s.yon === 0 ? Math.abs(x - s.x) > 30 : (x - s.x) * s.yon < -40) {
            const t = GLib.get_monotonic_time();
            if (s.yon)
                this._donus = [...this._donus.filter(o => t - o < 1000000), t];
            s.yon = Math.sign(x - s.x);
            s.x = x;
        } else if ((x - s.x) * s.yon > 0) {
            s.x = x;
        }
        if (this._donus.length < 4)
            return;
        this._donus = [];
        const otekiler = global.workspace_manager.get_active_workspace().list_windows()
            .filter(w => w !== this._w && normal(w) && w.get_monitor() === this._w.get_monitor());
        const acik = otekiler.filter(w => !w.minimized);
        if (acik.length) {
            this._sallanan = acik;
            acik.forEach(w => w.minimize());
        } else {
            this._sallanan?.filter(w => otekiler.includes(w)).forEach(w => w.unminimize());
            this._sallanan = null;
        }
    }

    _dur() {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
    }

    _bitir() {
        if (!this._id)
            return;
        this._dur();
        const w = this._w, s = this._cubuk?.bitir();
        this._w = null;
        if (s && w.get_compositor_private())
            this.koy(w, ...s);
    }

    // ------------------------------------------------ büyüt düğmesinin üstünde bekleme
    // Düğme uygulamanın kendi penceresinde çizilir, kabuk göremez: yeri, düğmelerin ölçüsünü zaten bizim
    // belirlediğimiz GTK pencerelerinde bilinir (sağdan ikinci, 46 piksel). Kendi başlığını çizenlerde açılmaz.
    _dugmede(x, y) {
        const ws = global.workspace_manager.get_active_workspace();
        const a = global.get_window_actors().reverse().find(o => {
            const w = o.meta_window, f = w.get_frame_rect();
            return o.visible && !w.minimized && w.located_on_workspace(ws) && x >= f.x && x < f.x + f.width && y >= f.y && y < f.y + f.height;
        });
        const w = a?.meta_window;
        if (!w || !normal(w) || !w.can_maximize() || !w.allows_resize() || w.is_fullscreen())
            return null;
        if (!w.get_gtk_application_id() && !(w.get_client_type() === Meta.WindowClientType.X11 && w.decorated))
            return null;
        const f = w.get_frame_rect(), k = St.ThemeContext.get_for_stage(global.stage).scale_factor, sag = f.x + f.width;
        return x >= sag - 92 * k && x < sag - 46 * k && y < f.y + 38 * k ? w : null;
    }

    _fare(x, y) {
        if (this._acikKart) {
            const b = this._acikKart, [bx, by] = b.get_transformed_position();
            const icinde = x >= bx - 14 && x < bx + b.width + 14 && y >= by - 44 && y < by + b.height + 14;
            if (icinde || this._dugmede(x, y)) {
                if (this._kapatId)
                    GLib.source_remove(this._kapatId);
                this._kapatId = 0;
            } else if (!this._kapatId) {
                this._kapatId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
                    this._kapatId = 0;
                    this._kartKapat();
                    return GLib.SOURCE_REMOVE;
                });
            }
            return;
        }
        const w = conf.buyutKart === false || Main.actionMode !== Shell.ActionMode.NORMAL || global.display.is_grabbed?.() ? null : this._dugmede(x, y);
        if (w === this._bekleyen)
            return;
        this._bekleyen = w;
        if (this._kartId)
            GLib.source_remove(this._kartId);
        this._kartId = !w ? 0 : GLib.timeout_add(GLib.PRIORITY_DEFAULT, 550, () => {
            this._kartId = 0;
            const [px, py, tus] = global.get_pointer();
            if (this._dugmede(px, py) === w && !(tus & Clutter.ModifierType.BUTTON1_MASK))
                this._kartAc(w);
            return GLib.SOURCE_REMOVE;
        });
    }

    _kartAc(w) {
        const b = this._acikKart = new St.BoxLayout({style_class: 'win-snap', reactive: true});
        snapKartlari(b, (z, sablon) => {
            this._kartKapat();
            if (w.get_compositor_private())
                this.koy(w, z, sablon);
        });
        Main.layoutManager.addTopChrome(b);
        const f = w.get_frame_rect(), m = Main.layoutManager.monitors[w.get_monitor()], [, bw] = b.get_preferred_width(-1);
        const k = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        b.set_position(Math.round(Math.max(m.x + 8, Math.min(m.x + m.width - bw - 8, f.x + f.width - 69 * k - bw / 2))), Math.round(f.y + 42 * k));
        b.set({opacity: 0, translation_y: -8});
        b.ease({opacity: 255, translation_y: 0, duration: 160, mode: AM.EASE_OUT_QUAD});
    }

    _kartKapat() {
        const b = this._acikKart;
        this._acikKart = this._bekleyen = null;
        b?.ease({opacity: 0, duration: 100, onStopped: () => b.destroy()});
    }

    destroy() {
        this._dur();
        this._izle?.();
        for (const id of [this._kartId, this._kapatId, ...this._idler])
            if (id)
                GLib.source_remove(id);
        this._acikKart?.destroy();
        this._ids.forEach(([o, id]) => o.disconnect(id));
        for (const w of this._yer.keys())
            w.disconnectObject(this.yardim.root);
        this._cubuk?.destroy();
        this.snap.destroy();
        this.yardim.destroy();
    }
}

// fare oynadıkça, en çok 0,1 saniyede bir fn(x, y); dönen işlev izlemeyi bitirir
function fareIzle(fn) {
    const t = (global.backend.get_cursor_tracker?.() ?? Meta.CursorTracker.get_for_display(global.display));
    let zaman = 0, id = 0;
    // bekleme sürerken sinyal bağlı değil: saniyede 1000 olay gönderen fare de yük bindirmez
    const bagla = () => (id = t.connect('position-invalidated', () => {
        t.disconnect(id);
        id = 0;
        zaman = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            zaman = 0;
            bagla();
            const [x, y] = global.get_pointer();
            fn(x, y);
            return GLib.SOURCE_REMOVE;
        });
    }));
    bagla();
    t.track_position?.();       // yalnız eski sürümlerde gerekli
    return () => {
        if (id)
            t.disconnect(id);
        t.untrack_position?.();
        if (zaman)
            GLib.source_remove(zaman);
    };
}

// pencere önizlemesinde grubun küçük resmi: pencereler yerleştikleri gibi
export function grupResmi(g, W, H) {
    const m = Main.layoutManager.monitors[g.m] ?? Main.layoutManager.primaryMonitor;
    const o = Math.min(W / m.width, H / m.height), gw = m.width * o, gh = m.height * o;
    const alan = new St.Widget({width: W, height: H});
    for (const [w, z] of g.uye) {
        if (!w.get_compositor_private())
            continue;
        const f = w.get_frame_rect(), k = kopya(w, Math.min(z[2] * gw / Math.max(1, f.width), z[3] * gh / Math.max(1, f.height)));
        k.set_position(Math.round((W - gw) / 2 + z[0] * gw), Math.round((H - gh) / 2 + z[1] * gh));
        alan.add_child(k);
    }
    return alan;
}

export const grupAdi = g => cev('Grup: {0}', g.uye.map(([w]) => w.get_title() ?? '').join(', '));
