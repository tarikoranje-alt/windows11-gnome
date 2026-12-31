// Görev çubuğundaki uygulama düğmeleri. Ana çubukla öbür ekranlardaki çubuklar (ek-cubuk.js) aynı sınıfı kullanır.
// conf.ayriDugme açıksa her pencerenin adıyla birlikte kendi düğmesi olur.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import {conf, mod, suruklenir, uygSimge} from './win-ortak.js';
import {dikey, ekler, kalinlik, simgeBoy} from './cubuk.js';

const AM = Clutter.AnimationMode, ORTA = Clutter.ActorAlign.CENTER;
const SHIFT = Clutter.ModifierType.SHIFT_MASK, CTRL = Clutter.ModifierType.CONTROL_MASK;
const ADLI = [72, 168];                     // adı yazan düğmenin en dar ve en geniş hali

export const adliMi = () => conf.ayriDugme && !dikey();

class Dugme {
    // pencere: yalnız o pencerenin düğmesi (birleştirme kapalıyken), yoksa uygulamanın bütün pencereleri
    constructor(liste, app, pencere = null) {
        this._liste = liste;
        this._bar = liste.win;
        this.app = app;
        this.pencere = pencere;
        this.actor = new St.Button({style_class: 'win-task-app', can_focus: true, track_hover: true,
            button_mask: St.ButtonMask.ONE | St.ButtonMask.TWO | St.ButtonMask.THREE});
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-task-box'});
        this._kutu = v;
        this._icon = uygSimge(app, simgeBoy());
        this._icon.set_pivot_point(0.5, 0.5);
        // simge + sağ üstünde sayı
        const ust = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align: pencere ? Clutter.ActorAlign.START : ORTA});
        ust.add_child(this._icon);
        this._sayi = new St.Label({style_class: 'win-rozet', visible: false, x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START,
            x_expand: true, y_expand: true, translation_x: 6, translation_y: -3});
        ust.add_child(this._sayi);
        if (pencere) {
            const s = new St.BoxLayout({style_class: 'win-task-satir'});
            s.add_child(ust);
            this._ad = new St.Label({style_class: 'win-task-ad', y_align: ORTA, x_expand: true});
            this._ad.clutter_text.ellipsize = 3;
            s.add_child(this._ad);
            v.add_child(s);
            this.actor.add_style_class_name('adli');
            const yaz = () => (this._ad.text = pencere.get_title() ?? '');
            pencere.connectObject('notify::title', yaz, this.actor);
            yaz();
        } else {
            v.add_child(ust);
        }
        const alt = new St.Widget({layout_manager: new Clutter.BinLayout(), x_align: ORTA});
        this._dot = new St.Widget({style_class: 'win-task-dot', width: 1, opacity: 0, x_align: ORTA, x_expand: true});
        alt.add_child(this._dot);
        this._ilerleme = new St.Widget({style_class: 'win-task-ilerleme', visible: false, width: 32});
        this._ilerleme.add_child(this._dolu = new St.Widget({style_class: 'win-task-dolu', width: 1}));
        alt.add_child(this._ilerleme);
        v.add_child(alt);
        this.actor.set_child(v);
        suruklenir(this.actor, app);
        this.actor.connect('clicked', (b, button) => this._click(button));
        // basınca simge küçülür, bırakınca (Windows 11'de) yaylanır
        this.actor.connect('notify::pressed', () => {
            const p = this.actor.pressed;
            this._icon.remove_all_transitions();
            this._icon.ease({scale_x: p ? 0.82 : 1, scale_y: p ? 0.82 : 1, duration: p ? 90 : 280,
                mode: p || mod.on ? AM.EASE_OUT_QUAD : AM.EASE_OUT_BACK});
        });
        this.actor.connect('notify::hover', () => {
            const on = this._bar.oniz;
            this._cizgi();
            if (this.actor.hover)
                on.gir(this);
            else
                on.ayril();
        });
        this.actor.connect('key-press-event', (a, ev) => this._tus(ev));
        this.actor.connect('notify::allocation', () => this._iconGeometry());
        this._winId = app.connect('windows-changed', () => {
            this._liste.degisti();
            this.update();
            this._bar.oniz.tazele(this);
        });
        this.rozet();
        this.update();
    }

    // hepsi: birleştirme kapalıyken de uygulamanın bütün pencereleri
    pencereler(hepsi = false) {
        return this.pencere && !hepsi ? [this.pencere] : this._liste.pencereler(this.app);
    }

    // simge ve düğme ölçüsü; varsayılan boyda ölçüleri stil dosyası verir. en: adı yazan düğmenin eni (0: ad gizli)
    boy(dar, en = ADLI[1]) {
        const n = simgeBoy(), ozel = !!(conf.kalin || conf.simgeBoy);
        this._icon.icon_size = n;
        const olcu = ozel ? n + (dar ? 10 : 18) : -1;
        if (this._ad) {
            this._ad.visible = en > 0;
            this.actor[en > 0 ? 'add_style_class_name' : 'remove_style_class_name']('adli');
        }
        this.actor.set_size(this._ad && en > 0 ? en : dikey() ? -1 : olcu, dikey() && ozel ? n + 14 : -1);
        this._kutu.y_align = ozel || dikey() ? ORTA : Clutter.ActorAlign.FILL;
    }

    update() {
        const wins = this.pencereler();
        const kimler = wins.map(w => `${w.get_id()}.${w.get_monitor()}`).join();
        if (kimler !== this._kimler) {
            this._kimler = kimler;
            this._iconGeometry(wins);
        }
        const focused = this.pencere ? this.pencere.has_focus()
            : Shell.WindowTracker.get_default().focus_app === this.app && wins.some(w => w.has_focus());
        const durum = `${Math.min(wins.length, 2)}${focused}${this.actor.has_style_class_name('dikkat')}`;
        if (durum === this._durum)
            return;
        this._durum = durum;
        this.actor[wins.length ? 'add_style_class_name' : 'remove_style_class_name']('running');
        this.actor[focused ? 'add_style_class_name' : 'remove_style_class_name']('focused');
        this.actor[wins.length > 1 ? 'add_style_class_name' : 'remove_style_class_name']('coklu');
        if (focused || !wins.length)
            this.actor.remove_style_class_name('dikkat');
        this._odak = focused;
        this._acik = wins.length > 0;
        this._cizgi();
    }

    // okunmamış sayısı ve kopyalama / indirme çubuğu
    rozet() {
        const {sayi, ilerleme} = conf.rozet === false ? {sayi: 0, ilerleme: null} : this._bar.rozetler.al(this.app);
        this._sayi.visible = sayi > 0;
        this._sayi.text = sayi > 99 ? '99+' : `${sayi}`;
        this._ilerleme.visible = ilerleme !== null;
        this._dot.visible = ilerleme === null;
        this._dolu.ease({width: Math.max(1, Math.round(32 * (ilerleme ?? 0))), duration: 200, mode: AM.EASE_OUT_QUAD});
    }

    // alttaki çalışıyor çizgisi: uzayıp kısalarak hareket eder
    _cizgi() {
        const dikkat = this.actor.has_style_class_name('dikkat');
        const tam = dikey() ? kalinlik() - 12 : 48;
        const w = !this._acik ? 0 : mod.on ? (this._odak || this.actor.hover || dikkat ? tam : tam - 10)
            : this._odak || dikkat ? 18 : 6;
        if (w === this._cizgiW)
            return;
        this._cizgiW = w;
        this._dot.remove_all_transitions();
        // genişlik hiç 0 olmaz: GNOME 48 yuvarlak köşeli 0 genişliği çizerken çöküyor
        this._dot.ease({width: w || 1, opacity: w ? 255 : 0, duration: 220, mode: AM.EASE_OUT_QUINT});
    }

    dikkat() {
        this.actor.add_style_class_name('dikkat');
        this._cizgi();
    }

    // küçültülen pencere bu simgeye doğru uçsun (birden çok çubukta: penceresiyle aynı ekrandaki)
    _iconGeometry(wins = this.pencereler()) {
        if (!this.actor.get_stage())
            return;
        const [x, y] = this.actor.get_transformed_position();
        const [w, h] = this.actor.get_transformed_size();
        const rect = new Mtk.Rectangle({x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h)});
        for (const win of wins)
            if (this._liste.ekranda(win))
                win.set_icon_geometry(rect);
    }

    bounce() {
        this._icon.remove_all_transitions();
        this._icon.ease({
            scale_x: 0.8, scale_y: 0.8, duration: 90, mode: AM.EASE_OUT_QUAD,
            onComplete: () => this._icon.ease({scale_x: 1, scale_y: 1, duration: 260, mode: AM.EASE_OUT_BACK}),
        });
    }

    // klavyeyle gelinmişken: menü tuşu, Alt+Shift+ok ile yer değiştirme, Esc ile çıkış
    _tus(ev) {
        const k = ev.get_key_symbol(), m = ev.get_state();
        const yon = {[Clutter.KEY_Left]: -1, [Clutter.KEY_Up]: -1, [Clutter.KEY_Right]: 1, [Clutter.KEY_Down]: 1}[k];
        if (k === Clutter.KEY_Menu || k === Clutter.KEY_F10 && m & SHIFT) {
            this._bar.uygMenu(this.app, this.actor);
        } else if (yon && m & SHIFT && m & Clutter.ModifierType.MOD1_MASK) {
            const f = AppFavorites.getAppFavorites(), id = this.app.get_id();
            const i = f.getFavorites().indexOf(this.app) + yon;
            if (f.isFavorite(id) && i >= 0 && i < f.getFavorites().length) {
                f.moveFavoriteToPos(id, i);
                this.actor.grab_key_focus();
            }
        } else if (yon) {
            this.actor.get_parent().navigate_focus(this.actor, yon > 0 ? St.DirectionType.TAB_FORWARD : St.DirectionType.TAB_BACKWARD, false);
        } else if (k === Clutter.KEY_Escape) {
            global.display.focus_default_window(global.get_current_time());
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _click(button) {
        this._bar.tooltip(this.actor, null, false);
        const [gx, gy, tuslar] = global.get_pointer();
        const wins = this.pencereler();
        if (button === 3) {
            this._bar.oniz.gizle();
            if (tuslar & SHIFT && wins[0])
                Main.wm._windowMenuManager.showWindowMenuForWindow(wins[0], Meta.WindowMenuType.WM, new Mtk.Rectangle({x: gx, y: gy, width: 1, height: 1}));
            else
                this._bar.uygMenu(this.app, this.actor, this.pencere);
            return;
        }
        // Ctrl: grubun pencereleri sırayla
        if (tuslar & CTRL && wins.length > 1) {
            this._bar.oniz.gizle();
            Main.activateWindow(wins.at(-1));
            return;
        }
        if (button === 2 || tuslar & SHIFT || !wins.length) {
            this.bounce();
            if (this.pencereler(true).length || this.app.get_windows().length)
                this.app.open_new_window(-1);
            else
                this.app.activate();
            return;
        }
        // birden çok pencere: Windows gibi önizlemeden seçtir
        if (wins.length > 1) {
            this._bar.oniz.goster(this);
            return;
        }
        this._bar.oniz.gizle();
        if (wins[0].has_focus())
            wins[0].minimize();
        else
            Main.activateWindow(wins[0]);
    }

    destroy() {
        this.app.disconnect(this._winId);
        this.pencere?.disconnectObject(this.actor);
        this.actor.destroy();
    }
}

export class Dugmeler {
    // kap: düğmelerin durduğu kutu (ilk çocuğu Görev Görünümü düğmesi); ekran: öbür ekrandaki çubukta o ekranın sırası
    constructor(win, kap, ekran = null) {
        this.win = win;
        this.kap = kap;
        this.ekran = ekran;
        this.gizli = [];
        this._l = new Map();                // uygulama ya da pencere → düğme
        this._sys = Shell.AppSystem.get_default();
    }

    get hepsi() {
        return [...this._l.values()];
    }

    bul(app) {
        return this.hepsi.find(b => b.app === app);
    }

    // pencere bu çubuğun ekranında mı; kendi çubuğu olmayan ekranlar ana çubuğa sayılır
    ekranda(w) {
        const m = w.get_monitor();
        return this.ekran === null ? !ekler.has(m) : m === this.ekran;
    }

    pencereler(app) {
        const orada = conf.ekUyg === 'orada' && ekler.size > 0;
        return app.get_windows().filter(w => !w.skip_taskbar && (!orada || this.ekranda(w)));
    }

    // pencere açıldı / kapandı: düğmelerin kendisi değişebilir
    degisti() {
        if (this._id || !adliMi() && !(conf.ekUyg === 'orada' && ekler.size))
            return;
        this._id = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._id = 0;
            this.yenile();
            return GLib.SOURCE_REMOVE;
        });
    }

    yenile() {
        const favs = AppFavorites.getAppFavorites().getFavorites(), running = this._sys.get_running();
        // çalışanlar: önceki sıralarını korusun, yeniler sona
        const prev = this.hepsi.map(b => b.app).filter(a => running.includes(a));
        const apps = [...new Set([...favs, ...prev, ...running])];
        const orada = conf.ekUyg === 'orada' && ekler.size > 0, adli = adliMi();
        const want = [];
        for (const a of apps) {
            const p = this.pencereler(a);
            if (adli && p.length)
                p.sort((x, y) => x.get_stable_sequence() - y.get_stable_sequence()).forEach(w => want.push([w, a, w]));
            else if (!orada || p.length || this.ekran === null && favs.includes(a))
                want.push([a, a, null]);
        }
        const kalan = new Set(want.map(w => w[0]));
        for (const [k, b] of this._l) {
            if (!kalan.has(k)) {
                b.destroy();
                this._l.delete(k);
            }
        }
        want.forEach(([k, app, w], i) => {
            let b = this._l.get(k);
            if (!b) {
                b = new Dugme(this, app, w);
                this._l.set(k, b);
                this.kap.add_child(b.actor);
                b.actor.opacity = 0;
                b.actor.ease({opacity: 255, duration: 200});
            }
            this.kap.set_child_at_index(b.actor, i + 1);
            b.update();
        });
        this.win._yerSonra();
    }

    guncelle() {
        this.hepsi.forEach(b => b.update());
    }

    rozetle() {
        this.hepsi.forEach(b => b.rozet());
    }

    // Şeridi verilen uzunluğa sığdır: önce adlar kısalır, sonra arama kutusu, sonra aralıklar daralır,
    // en son sığmayan düğmeler taşma düğmesine girer. s: {serit, ara, araYazi, tasma, kutu}; uz(): öğenin uzunluğu
    sigdir(s, yer, uz) {
        const btns = this.sirali(), adli = btns.filter(b => b.pencere).length;
        const en = () => uz(s.serit);
        btns.forEach(b => {
            b.actor.show();
            b.boy(false);
        });
        s.tasma.hide();
        s.serit.remove_style_class_name('dar');
        const ara = v => {
            s.araYazi.visible = v;
            s.ara[v ? 'remove_style_class_name' : 'add_style_class_name']('dar');
        };
        ara(s.kutu);
        if (adli && en() > yer) {
            const n = Math.floor(ADLI[1] - (en() - yer) / adli);
            btns.forEach(b => b.boy(false, n >= ADLI[0] ? n : 0));
        }
        if (s.kutu && en() > yer)
            ara(false);
        if (en() > yer) {
            s.serit.add_style_class_name('dar');
            btns.forEach(b => b.boy(true, 0));
        }
        this.gizli = [];
        while (en() > yer && btns.length > 1) {
            const b = btns.pop();
            b.actor.hide();
            this.gizli.unshift(b);
            s.tasma.show();
        }
        return en();
    }

    sirali() {
        const s = this.kap.get_children();
        return this.hepsi.sort((a, b) => s.indexOf(a.actor) - s.indexOf(b.actor));
    }

    destroy() {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
        this.hepsi.forEach(b => b.destroy());
        this._l.clear();
    }
}
