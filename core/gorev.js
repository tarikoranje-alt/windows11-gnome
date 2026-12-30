// Windows Görev Görünümü + Alt+Tab.
//  - Genel Bakış yalnızca açık pencereleri gösterir: koyulaşmış arka plan, her pencerenin
//    üstünde simge + ad + kapat, altta masaüstü şeridi ("Yeni masaüstü").
//  - GNOME'un uygulama ızgarasına (3 parmakla ikinci kez yukarı) ve aramasına geçilmez.
//  - Alt+Tab: başlıklı, pencere oranında büyük önizlemeler.
// Sınıf yamaları (WindowPreview, Workspace, WindowIcon...) destroy() ile geri alınır.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as AltTab from 'resource:///org/gnome/shell/ui/altTab.js';
import * as SwitcherPopup from 'resource:///org/gnome/shell/ui/switcherPopup.js';
import {WindowPreview} from 'resource:///org/gnome/shell/ui/windowPreview.js';
import {Workspace} from 'resource:///org/gnome/shell/ui/workspace.js';
import {uygSimge} from './win-ortak.js';
import {cev} from './dil.js';

const IZGARA = 2, PENCERE = 1;      // ControlsState.APP_GRID, WINDOW_PICKER
const AM = Clutter.AnimationMode;
const BAS = 32;                     // pencere başlığı yüksekliği (Görev Görünümü)
const V = Clutter.Orientation.VERTICAL;

const wsm = () => global.workspace_manager;
const normal = w => w.get_window_type() === Meta.WindowType.NORMAL && !w.skip_taskbar;
const uygOf = w => Shell.WindowTracker.get_default().get_window_app(w);

// Pencerenin (gölgesiz) küçük kopyası; k = ölçek
function kopya(w, k) {
    const f = w.get_frame_rect(), b = w.get_buffer_rect();
    const kes = new St.Widget({clip_to_allocation: true, width: Math.max(1, Math.round(f.width * k)), height: Math.max(1, Math.round(f.height * k))});
    const klon = new Clutter.Clone({source: w.get_compositor_private()});
    klon.set_size(b.width * k, b.height * k);
    klon.set_position((b.x - f.x) * k, (b.y - f.y) * k);
    kes.add_child(klon);
    return kes;
}

export function masaustuEkle() {
    const m = wsm();
    return m.append_new_workspace(false, global.get_current_time());
}

// pencereleri yandaki masaüstüne taşıyıp masaüstünü kapat
export function masaustuKapat(ws) {
    const m = wsm();
    if (m.n_workspaces < 2)
        return;
    const i = ws.index();
    const yan = m.get_workspace_by_index(i > 0 ? i - 1 : 1);
    for (const w of ws.list_windows())
        if (!w.is_on_all_workspaces())
            w.change_workspace(yan);
    if (ws.active)
        yan.activate(global.get_current_time());
    m.remove_workspace(ws, global.get_current_time());
}

// ------------------------------------------------------------------ Alttaki masaüstü şeridi
class Serit {
    constructor(adj) {
        this._adj = adj;
        this.box = new St.BoxLayout({style_class: 'win-masalar', visible: false, reactive: true});
        Main.layoutManager.overviewGroup.add_child(this.box);
        this._ids = [
            [adj, adj.connect('notify::value', () => this._kay())],
            [Main.overview, Main.overview.connect('showing', () => this.doldur())],
            [Main.overview, Main.overview.connect('hidden', () => this._bosalt())],
            ...['notify::n-workspaces', 'active-workspace-changed', 'workspaces-reordered'].map(s =>
                [wsm(), wsm().connect(s, () => this._sonra())]),
        ];
        const d = global.display;
        this._ids.push([d, d.connect('window-created', () => this._sonra())]);
        const wm = global.window_manager;
        for (const s of ['destroy', 'minimize', 'unminimize'])
            this._ids.push([wm, wm.connect(s, () => this._sonra())]);
    }

    _sonra() {
        if (this._id || !this.box.visible)
            return;
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => {
            this._id = 0;
            if (this.box.visible)
                this.doldur();
            return GLib.SOURCE_REMOVE;
        });
    }

    _bosalt() {
        this.box.hide();
        this.box.destroy_all_children();
    }

    doldur() {
        const mon = Main.layoutManager.primaryMonitor;
        const wa = Main.layoutManager.getWorkAreaForMonitor(mon.index);
        this.box.destroy_all_children();
        const n = wsm().n_workspaces;
        // çok masaüstünde kutular küçülür, şerit ekrana sığar
        const H = Math.max(44, Math.min(84, Math.round(wa.height * 0.105), Math.floor(((wa.width - 40) / (n + 1) - 24) * mon.height / mon.width)));
        const W = Math.round(H * mon.width / mon.height);
        for (let i = 0; i < n; i++)
            this.box.add_child(this._kutu(wsm().get_workspace_by_index(i), i, W, H, mon));
        const yeni = new St.Button({style_class: 'win-masa-kutusu', can_focus: true, name: 'yeni'});
        const v = new St.BoxLayout({orientation: V, style_class: 'win-masa-ici'});
        v.add_child(new St.Label({text: cev('Yeni masaüstü'), style_class: 'win-masa-yazi', height: 20}));
        const art = new St.Bin({style_class: 'win-masa-yeni', width: W, height: H,
            child: new St.Icon({icon_name: 'list-add-symbolic', icon_size: 20})});
        v.add_child(art);
        yeni.set_child(v);
        yeni.connect('clicked', () => masaustuEkle());
        this.box.add_child(yeni);
        this.box.show();
        const [, w] = this.box.get_preferred_width(-1);
        const [, h] = this.box.get_preferred_height(-1);
        this.box.set_position(Math.round(wa.x + (wa.width - w) / 2), Math.round(wa.y + wa.height - h - 10));
        // pencerelere kalan alan şeridin üstünde biter
        if (this.boy !== h + 10) {
            this.boy = h + 10;
            Main.overview._overview._controls.layout_manager.layout_changed();
        }
        this._kay();
    }

    _kutu(ws, i, W, H, mon) {
        const b = new St.Button({style_class: 'win-masa-kutusu', can_focus: true, track_hover: true});
        const v = new St.BoxLayout({orientation: V, style_class: 'win-masa-ici'});
        const ust = new St.BoxLayout({x_expand: true, height: 20});
        ust.add_child(new St.Label({text: cev('Masaüstü {0}', i + 1), style_class: 'win-masa-yazi', x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
        if (wsm().n_workspaces > 1) {
            const x = new St.Button({style_class: 'win-masa-kapat', child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 12}), opacity: 0});
            x.connect('clicked', () => masaustuKapat(ws));
            const gor = () => (x.opacity = b.hover || x.hover ? 255 : 0);
            b.connect('notify::hover', gor);
            ust.add_child(x);
        }
        v.add_child(ust);
        const k = H / mon.height;
        const ekran = new St.Widget({style_class: 'win-masa-ekran', clip_to_allocation: true, width: W, height: H});
        const bg = Main.layoutManager._bgManagers?.[mon.index]?.backgroundActor;
        if (bg?.content?.background) {
            // kopya (Clone) olmaz: GNOME duvar kağıdının pencere altında kalan yerini hiç çizmez, orası gri çıkar
            const z = new Meta.BackgroundActor({meta_display: global.display, monitor: mon.index});
            z.content.background = bg.content.background;
            z.set_size(mon.width, mon.height);
            z.set_scale(k, k);
            ekran.add_child(z);
        }
        for (const w of global.display.sort_windows_by_stacking(ws.list_windows().filter(o => normal(o) && !o.minimized && o.get_monitor() === mon.index))) {
            const f = w.get_frame_rect();
            const c = kopya(w, k);
            c.set_position(Math.round((f.x - mon.x) * k), Math.round((f.y - mon.y) * k));
            ekran.add_child(c);
        }
        v.add_child(ekran);
        v.add_child(new St.Widget({style_class: 'win-masa-cizgi', x_align: Clutter.ActorAlign.CENTER, opacity: ws.active ? 255 : 0}));
        b.set_child(v);
        b.connect('clicked', () => {
            if (!ws.active)
                ws.activate(global.get_current_time());
            Main.overview.hide();
        });
        // pencereyi masaüstüne sürükle-bırak
        b._delegate = {
            handleDragOver: src => src?.metaWindow ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.CONTINUE,
            acceptDrop: src => {
                if (!src?.metaWindow)
                    return false;
                src.metaWindow.change_workspace(ws);
                this._sonra();
                return true;
            },
        };
        return b;
    }

    // Genel Bakış açılırken aşağıdan gelir, hareketle birlikte
    _kay() {
        if (!this.box.visible)
            return;
        const p = Math.min(1, this._adj.value) || 0;
        this.box.opacity = Math.round(255 * p);
        this.box.translation_y = (1 - p) * 90;
    }

    destroy() {
        if (this._id)
            GLib.source_remove(this._id);
        for (const [o, id] of this._ids)
            o.disconnect(id);
        this.box.destroy();
    }
}

// ------------------------------------------------------------------
export class Gorev {
    constructor(win) {
        this._geri = [];
        const ov = Main.overview;
        const c = this._c = ov._overview._controls;
        const basla = c.gestureBegin, kay = c._shiftState;
        this._koy(c, 'gestureBegin', tracker => basla.call(c, {
            confirmSwipe: (d, nokta, p, iptal) => tracker.confirmSwipe(d,
                nokta.filter(n => n < IZGARA), Math.min(p, PENCERE), Math.min(iptal, PENCERE)),
        }));
        this._koy(c, '_shiftState', yon => {
            if (yon === Meta.MotionDirection.UP && c._stateAdjustment.getStateTransitionParams().finalState >= PENCERE)
                return;
            kay.call(c, yon);
        });
        this._koy(ov, 'showApps', () => win.start.open());
        this._koy(c._searchController, 'startSearch', () => {});
        // GNOME 51 yazılanı startSearch'e uğramadan arama kutusuna yolluyor
        const yazi = c._searchController._text;
        if (yazi?.set_input_interceptor) {
            const kes = () => yazi.set_input_interceptor(null);
            this._kes = ov.connect('showing', kes);
            if (ov.visible)
                kes();
        }
        this._koy(c, '_updateThumbnailsBox', () => c._thumbnailsBox.hide());
        this._kucuk = c._thumbnailsBox.connect('notify::visible', () => c._thumbnailsBox.visible && c._thumbnailsBox.hide());
        c._thumbnailsBox.hide();
        c._searchEntryBin.hide();
        this._dash = ov.dash;
        this._dash.hide();
        // Pencereler yalnız şeridin üstünde kalan yere dizilir. GNOME alta en çok ekranın %16'sını
        // ayırıyor: küçük ekranda şerit pencerelerin üstüne biniyordu.
        const lm = c.layout_manager, kutuHesap = lm._computeWorkspacesBoxForState;
        this._koy(lm, '_computeWorkspacesBoxForState', (durum, ...a) => {
            const b = kutuHesap.call(lm, durum, ...a);
            if (durum === PENCERE && this.serit) {
                const wa = lm._workAreaBox, ust = wa.y1 + BAS + 14;      // pencerenin üstündeki başlık da sığsın
                b.set_origin(wa.x1, ust);
                b.set_size(wa.get_width(), Math.max(60, wa.y2 - (this.serit.boy ?? 150) - 14 - ust));
            }
            return b;
        });

        this._yamala();
        this.serit = new Serit(c._stateAdjustment);
    }

    // örneğe (ya da prototipe) yeni işlev koy, geri almayı kaydet
    _koy(nesne, ad, fn) {
        const vardi = Object.hasOwn(nesne, ad), eski = nesne[ad];
        nesne[ad] = fn;
        this._geri.push(() => {
            if (vardi)
                nesne[ad] = eski;
            else
                delete nesne[ad];
        });
        return eski;
    }

    _yamala() {
        const self = this;
        // Görev Görünümü'nde pencere başlığı: simge + ad, sağda kapat
        const wp = WindowPreview.prototype;
        const kur = this._koy(wp, '_init', function (metaWindow, ...a) {
            kur.call(this, metaWindow, ...a);
            self._baslik(this, metaWindow);
        });
        this._koy(wp, '_updateIconScale', function () {
            this._icon.set({scale_x: 0, scale_y: 0});
            if (this._winBas)
                this._winBas.opacity = Math.round(255 * Math.min(1, this._overviewAdjustment.value));
        });
        const ust = this._koy(wp, 'chromeHeights', function () {
            const [a, b] = ust.call(this);
            return [Math.max(a, BAS + 8), Math.min(b, 12)];
        });

        // duvar kağıdı kartı yerine bulanık/koyu zemin: masaüstü solarak kaybolur
        const wk = Workspace.prototype;
        const wsKur = this._koy(wk, '_init', function (ws, mon, adj) {
            wsKur.call(this, ws, mon, adj);
            const sol = () => (this._background.opacity = Math.round(255 * Math.max(0, 1 - adj.value * 1.4)));
            adj.connectObject('notify::value', sol, this);
            sol();
        });

        // Alt+Tab
        let kare = true;
        const sl = SwitcherPopup.SwitcherList.prototype;
        const slKur = this._koy(sl, '_init', function (k) {
            slKur.call(this, k && kare);
        });
        const pop = AltTab.WindowSwitcherPopup.prototype;
        const popKur = this._koy(pop, '_init', function () {
            kare = false;
            try {
                popKur.call(this);
            } finally {
                kare = true;
            }
            this._switcherList.add_style_class_name('win-alttab');
            this._switcherList._label.opacity = 0;      // ad zaten her pencerenin üstünde
        });
        this._koy(AltTab.WindowIcon.prototype, '_init', function (window) {
            St.BoxLayout.prototype._init.call(this, {style_class: 'win-at-oge', orientation: V});
            this.window = window;
            this.app = uygOf(window);
            this.label = new St.Label({text: window.get_title() ?? ''});
            const r = window.get_frame_rect(), f = {width: Math.max(1, r.width), height: Math.max(1, r.height)};
            const m = Main.layoutManager.primaryMonitor;
            const H = Math.round(Math.min(200, m.height * 0.2)), enCok = Math.round(m.width * 0.24);
            const k = Math.min(H / f.height, enCok / f.width);
            const w = Math.max(150, Math.round(f.width * k));
            const bas = new St.BoxLayout({style_class: 'win-at-bas', width: w});
            if (this.app)
                bas.add_child(uygSimge(this.app, 16));
            const ad = new St.Label({text: window.get_title() ?? '', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            ad.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            bas.add_child(ad);
            this.add_child(bas);
            this._icon = new St.Widget({width: w, height: H, layout_manager: new Clutter.BinLayout()});
            const kp = kopya(window, k);
            kp.set({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER, x_expand: true, y_expand: true});
            this._icon.add_child(kp);
            this.add_child(this._icon);
        });
    }

    _baslik(on, w) {
        const kap = on.window_container;
        const b = on._winBas = new St.BoxLayout({style_class: 'win-gorev-bas', height: BAS});
        const app = uygOf(w);
        if (app) {
            const ic = uygSimge(app, 16);
            ic.y_align = Clutter.ActorAlign.CENTER;
            b.add_child(ic);
        }
        const ad = new St.Label({text: w.get_title() ?? '', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        ad.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        b.add_child(ad);
        w.connectObject('notify::title', () => (ad.text = w.get_title() ?? ''), b);
        const {X, Y, WIDTH} = Clutter.BindCoordinate;
        b.add_constraint(new Clutter.BindConstraint({source: kap, coordinate: X}));
        b.add_constraint(new Clutter.BindConstraint({source: kap, coordinate: WIDTH}));
        b.add_constraint(new Clutter.BindConstraint({source: kap, coordinate: Y, offset: -BAS}));
        on.insert_child_at_index(b, 0);
        b.opacity = 0;
        // GNOME'un alttaki yazısı görünmesin (erişilebilirlik adı olarak kalır)
        on._title.set_scale(0, 0);
        // kapat düğmesi başlığın sağ ucuna
        const x = on._closeButton;
        x.clear_constraints();
        x.add_style_class_name('win-gorev-kapat');
        x.child.icon_size = 14;
        x.add_constraint(new Clutter.BindConstraint({source: kap, coordinate: Y, offset: -BAS}));
        x.add_constraint(new Clutter.BindConstraint({source: kap, coordinate: X}));
        x.add_constraint(new Clutter.AlignConstraint({source: kap, align_axis: Clutter.AlignAxis.X_AXIS, factor: 1}));
        on._updateIconScale();
    }

    destroy() {
        this.serit.destroy();
        this._geri.reverse().forEach(f => f());
        const c = this._c;
        c._thumbnailsBox.disconnect(this._kucuk);
        if (this._kes) {
            Main.overview.disconnect(this._kes);
            // GNOME her açılışta kendisi bağlar; yalnız şu an açıksa bizim söktüğümüz geri konur
            if (Main.overview.visible)
                c._searchController._text.set_input_interceptor(global.stage);
        }
        c._searchEntryBin.show();
        c._updateThumbnailsBox();
        this._dash.show();
    }
}
