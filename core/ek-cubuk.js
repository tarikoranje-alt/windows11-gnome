// Öbür ekranların görev çubuğu: Başlat, arama, Görev Görünümü, uygulamalar ve saat (sistem simgeleri Windows'taki gibi
// yalnız ana çubukta). Yeri, boyu ve görünüşü ana çubukla aynıdır.
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf, mod, simge, uygAd} from './win-ortak.js';
import {basta, dikey, ekler, Gizlenen, kalinlik, simgeBoy, yan} from './cubuk.js';
import {Dugmeler} from './dugmeler.js';
import {cev} from './dil.js';

const AM = Clutter.AnimationMode, V = Clutter.Orientation.VERTICAL, H = Clutter.Orientation.HORIZONTAL, ORTA = Clutter.ActorAlign.CENTER;
const ikon = (icon_name, icon_size) => new St.Icon({icon_name, icon_size});

class EkCubuk extends Gizlenen {
    constructor(win, ekran, tut) {
        const kutu = new St.Widget({layout_manager: new Clutter.BinLayout(), name: 'win11WinEkCubuk'});
        Main.layoutManager.addChrome(kutu, {affectsStruts: true, trackFullscreen: true});
        super(kutu, tut, () => Main.layoutManager.monitors[ekran] ?? Main.layoutManager.primaryMonitor);
        this.win = win;
        this.kutu = kutu;
        // adı ve sınıfları ana çubuğunkiyle aynı: aynı biçim kuralları geçer
        this.bar = new St.Widget({name: 'panel', reactive: true, x_expand: true, y_expand: true});
        kutu.add_child(this.bar);
        const s = this.serit = new St.BoxLayout({style_class: 'win-serit'});
        this.bar.add_child(s);

        this._basla = new St.Button({style_class: 'panel-button win-start-btn', can_focus: true, accessible_name: cev('Başlat'),
            button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE,
            child: new St.Icon({gicon: simge(mod.on ? 'basla10-symbolic' : 'basla'), style_class: 'win-start-icon'})});
        this._basla.child.set_pivot_point(0.5, 0.5);
        this._basla.connect('clicked', (b, dugme) => {
            if (dugme === 3) {
                win._gucMenu(this._basla);
                return;
            }
            b.child.scale_x = b.child.scale_y = 0.78;
            b.child.ease({scale_x: 1, scale_y: 1, duration: 300, mode: AM.EASE_OUT_BACK});
            win.start.toggle(this._ekran());
        });
        this.ara = new St.Button({style_class: 'win-search', can_focus: true, y_align: ORTA});
        const sb = new St.BoxLayout({style_class: 'win-search-box', x_expand: true});
        sb.add_child(ikon('system-search-symbolic', 16));
        this.araYazi = new St.Label({text: cev(mod.on ? 'Aramak için buraya yazın' : 'Ara'), y_align: ORTA});
        sb.add_child(this.araYazi);
        this.ara.set_child(sb);
        this.ara.connect('clicked', () => win.start.toggle(this._ekran()));
        const t = this._uyg = new St.BoxLayout({style_class: 'win-tasks'});
        this._gorev = new St.Button({style_class: 'win-task-app win-taskview', can_focus: true,
            child: new St.Icon({gicon: simge(mod.on ? 'gorev10-symbolic' : 'gorev-gorunumu')})});
        this._gorev.connect('clicked', () => {
            win.start.close();
            Main.overview.toggle();
        });
        this._gorev.connect('notify::hover', () => win.tooltip(this._gorev, cev('Görev Görünümü'), this._gorev.hover));
        t.add_child(this._gorev);
        this.tasma = new St.Button({style_class: 'win-task-app', visible: false, child: ikon('view-more-horizontal-symbolic', 16)});
        this.tasma.connect('clicked', () => win.tasmaMenu(this.dug, this.tasma));
        for (const c of [this._basla, this.ara, t, this.tasma])
            s.add_child(c);
        this.dug = new Dugmeler(win, t, ekran);

        // saat + masaüstü şeridi
        this._sag = new St.BoxLayout();
        this.bar.add_child(this._sag);
        const k = this._saatKutu = new St.BoxLayout({orientation: V, style_class: 'win-clock', y_align: ORTA, x_expand: true});
        this._bagli = [];
        for (const a of [win._time, win._date]) {
            const l = new St.Label({style_class: a.style_class, x_align: Clutter.ActorAlign.END});
            for (const p of ['text', 'visible', 'x-align', 'style'])
                this._bagli.push(a.bind_property(p, l, p, GObject.BindingFlags.SYNC_CREATE));
            k.add_child(l);
        }
        this._saat = new St.Button({style_class: 'panel-button win-clock-button win-saat', can_focus: true, y_expand: true, child: k});
        this._saat.connect('clicked', () => this._takvim());
        this._sag.add_child(this._saat);
        this._masa = new St.Button({style_class: 'win-show-desktop', can_focus: true, y_expand: true});
        this._masa.connect('clicked', () => win._showDesktop());
        this._sag.add_child(this._masa);

        this.bar.connect('button-press-event', (a, ev) => {
            if (ev.get_button() !== 3 || global.stage.get_event_actor(ev) !== this.bar)
                return Clutter.EVENT_PROPAGATE;
            win._cubukMenu(...ev.get_coords());
            return Clutter.EVENT_STOP;
        });
        t._delegate = win._tasks._delegate;
        this._bicim = Main.panel.connect('notify::style', () => this._stil());
        this._serId = [s, this._sag].map(a => [a, a.connect('notify::width', () => this._sonra())]);
    }

    _stil() {
        const b = Main.panel.get_style()?.replace(/transition-duration:[^;]*;?/, '');
        if ((this.bar.get_style() ?? '') !== (b ?? ''))
            this.bar.set_style(b || null);
    }

    // takvim ve bildirimler GNOME'un tek menüsüdür: bu saatin yanında açılır, kapanınca yerine döner
    _takvim() {
        const m = Main.panel.statusArea.dateMenu?.menu;
        if (!m)
            return;
        if (m.isOpen) {
            m.close();
            return;
        }
        const asil = m.sourceActor;
        m.sourceActor = this._saat;
        const geri = this._takvimGeri = () => {
            this._takvimGeri = null;
            m.disconnect(id);
            m.sourceActor = asil;
        };
        const id = m.connect('open-state-changed', (o, acik) => acik || geri());
        m.open();
    }

    _sonra() {
        this.win._yerSonra();
    }

    // yer, boy, sınıflar
    uygula() {
        const m = this._ekran(), d = dikey(), k = kalinlik();
        this.bar.style_class = Main.panel.style_class;
        this.bar.set_size(d ? k : m.width, d ? m.height : k);
        this.kutu.set_size(d ? k : m.width, d ? m.height : k);
        this.kutu.set_position(m.x + (yan() === 'sag' ? m.width - k : 0), m.y + (yan() === 'alt' ? m.height - k : 0));
        this._stil();
        if (this._bulanik)
            this._bulanik.brightness = this.win.cubuk._bulanik?.brightness ?? 1;
        this.serit.orientation = this._uyg.orientation = this._sag.orientation = d ? V : H;
        const n = simgeBoy();
        this._basla.child.icon_size = mod.on ? Math.round(n * 0.75) : n;
        this._gorev.child.icon_size = mod.on ? Math.round(n * 0.75) : n - 2;
        this._gorev.visible = conf.gorevDugme !== false;
        this.ara.visible = conf.arama !== 'yok';
        this.ara.x_align = d ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.START;
        this.ara.child.x_align = d ? ORTA : Clutter.ActorAlign.START;
        const yok = x => conf.tepsiGizli.includes(x);
        this._saat.visible = !yok('saat');
        this._masa.visible = !yok('serit');
        this._gizlenme(!!conf.gizle, m);
        this.dug.yenile();
        this.dug.rozetle();
        this.yerlestir();
    }

    yerlestir() {
        if (!this.bar.get_stage())
            return;
        const m = this._ekran(), d = dikey(), k = kalinlik(), W = d ? m.height : m.width;
        const uz = a => (d ? a.get_preferred_height(k) : a.get_preferred_width(-1))[1];
        this.serit.set_size(d ? k : -1, d ? -1 : k);
        this._sag.set_size(d ? k : -1, d ? -1 : k);
        const sag = uz(this._sag), sol = basta(), bas = mod.on ? 0 : 6;
        const w = this.dug.sigdir({serit: this.serit, ara: this.ara, araYazi: this.araYazi, tasma: this.tasma,
            kutu: !['simge', 'yok'].includes(conf.arama) && !d}, W - sag - bas - 8, uz);
        const x = Math.round(sol ? bas : Math.max(bas, Math.min((W - w) / 2, W - sag - 8 - w)));
        this.serit.set_position(d ? 0 : x, d ? x : 0);
        this._sag.set_position(d ? 0 : W - Math.round(sag), d ? W - Math.round(sag) : 0);
        this.dug.guncelle();
    }

    destroy() {
        this._takvimGeri?.();
        this._bekleme(false);
        Main.panel.disconnect(this._bicim);
        this._serId.forEach(([a, id]) => a.disconnect(id));
        this._bagli.forEach(b => b.unbind());
        this.dug.destroy();
        this._tetik.destroy();
        this.kutu.destroy();
    }
}

// ekranlar değişince, ayar değişince ve kilit açılınca çağrılır
export function ekleriKur(win, tut) {
    ekleriKaldir();
    if (conf.ekCubuk === false || Main.sessionMode.isLocked)
        return;
    const lm = Main.layoutManager;
    lm.monitors.forEach((m, i) => {
        if (i !== lm.primaryIndex)
            ekler.set(i, new EkCubuk(win, i, tut));
    });
    ekler.forEach(c => c.uygula());
}

export function ekleriKaldir() {
    const l = [...ekler.values()];
    ekler.clear();
    l.forEach(c => c.destroy());
}

export const tasmaOgeleri = dug => dug.gizli.map(b => ({ad: b.pencere?.get_title() ?? uygAd(b.app),
    fn: () => (b.pencere ? Main.activateWindow(b.pencere) : b.app.activate())}));
