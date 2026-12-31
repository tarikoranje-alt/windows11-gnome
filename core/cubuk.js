// Görev çubuğunun yeri (alt, üst, sol, sağ), kalınlığı, görünüşü ve otomatik gizlenmesi.
// GNOME paneli yalnız yatay dizilir: dikeyken yerleştirme işlevi (vfunc_allocate) değiştirilir,
// kilit ekranında ve destroy() sonrasında GNOME'un kendi yerleşimi çalışır.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf, mod} from './win-ortak.js';

const Gi = imports._gi;
const YANLAR = ['alt', 'ust', 'sol', 'sag'];
const AM = Clutter.AnimationMode;
const sinir = (v, a, b) => Math.max(a, Math.min(b, v));

export const KALIN = [36, 80], SIMGE = [16, 56];
export const yan = () => (YANLAR.includes(conf.yan) ? conf.yan : 'alt');
export const dikey = () => yan() === 'sol' || yan() === 'sag';
export const basta = () => mod.on || conf.hiza === 'sol';
export const kalinlik = () => sinir(Math.round(conf.kalin) || (mod.on ? 40 : 48), ...KALIN);
export const simgeBoy = () => sinir(Math.round(conf.simgeBoy) || Math.round(kalinlik() * (mod.on ? 0.6 : 0.54)), SIMGE[0], Math.min(SIMGE[1], kalinlik() - 12));
const secilmis = () => Number.isFinite(conf.saydam) && conf.saydam >= 0;      // (null >= 0 doğrudur)
export const saydamlik = koyu => (secilmis() ? sinir(conf.saydam, 0, 100) : mod.on ? 14 : koyu ? 16 : 18);

// Öbür ekranlardaki çubuklar (ek-cubuk.js): ekran sırası → o ekranın çubuğu
export const ekler = new Map();

// (x, y) hangi çubuklu ekranda; çubuğu olmayan yer ana ekran sayılır
export function noktaEkrani(x, y) {
    const lm = Main.layoutManager;
    return lm.monitors.find(m => ekler.has(m.index) && x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) ?? lm.primaryMonitor;
}

// öğenin durduğu çubuğun ekranı (çubuk gizlenirken ekranın dışına kayar: yerine değil sahibine bakılır)
export function ogeEkrani(oge) {
    for (const [i, c] of ekler)
        if (c.bar.contains(oge))
            return Main.layoutManager.monitors[i] ?? Main.layoutManager.primaryMonitor;
    return Main.layoutManager.primaryMonitor;
}

// çubuktan arta kalan alan, ekranın sol üst köşesine göre
export function bosAlan(m) {
    const k = kalinlik(), y = yan(), d = dikey();
    return {x: y === 'sol' ? k : 0, y: y === 'ust' ? k : 0, w: m.width - (d ? k : 0), h: m.height - (d ? 0 : k)};
}

// çubuğa doğru d piksel kayma
export const kayma = d => ({
    translation_x: {sol: -d, sag: d}[yan()] ?? 0,
    translation_y: {alt: d, ust: -d}[yan()] ?? 0,
});

// çubuktaki öğenin hemen yanında açılan w×h kutunun yeri (sahne koordinatı)
export function yaninda(oge, w, h, ara) {
    const m = ogeEkrani(oge), k = kalinlik();
    const [x, y] = oge.get_transformed_position(), [ow, oh] = oge.get_transformed_size();
    const yx = sinir(x + ow / 2 - w / 2, m.x + 8, Math.max(m.x + 8, m.x + m.width - w - 8));
    const yy = sinir(y + oh / 2 - h / 2, m.y + 8, Math.max(m.y + 8, m.y + m.height - h - 8));
    return {
        alt: [yx, m.y + m.height - k - h - ara], ust: [yx, m.y + k + ara],
        sol: [m.x + k + ara, yy], sag: [m.x + m.width - k - w - ara, yy],
    }[yan()].map(Math.round);
}

export const menuYani = () => ({alt: St.Side.BOTTOM, ust: St.Side.TOP, sol: St.Side.LEFT, sag: St.Side.RIGHT})[yan()];

// çubuktan açılan sağ tık menüsünün ucu: verilen noktanın çubuk kenarındaki izdüşümü
export function menuNokta(x, y, m = noktaEkrani(x, y)) {
    const k = kalinlik() + 4;
    return {alt: [x, m.y + m.height - k], ust: [x, m.y + k], sol: [m.x + k, y], sag: [m.x + m.width - k, y]}[yan()];
}

// nokta (sahne) bir çubuğun üstünde mi
export function cubukta(x, y, m = noktaEkrani(x, y)) {
    const b = bosAlan(m);
    if (!m || x < m.x || x >= m.x + m.width || y < m.y || y >= m.y + m.height)
        return false;
    return x < m.x + b.x || x >= m.x + b.x + b.w || y < m.y + b.y || y >= m.y + b.y + b.h;
}

// Otomatik gizlenen çubuk: ana çubukla öbür ekranlardakilerin ortak yanı
// Güç tasarrufunda bulanıklık kapanır (Windows da öyle yapar): ekran her yenilendiğinde GPU'ya iş çıkarır
const guc = Gio.PowerProfileMonitor.dup_default();
export const tasarruf = () => guc.power_saver_enabled;
export function gucIzle(fn) {
    const id = guc.connect('notify::power-saver-enabled', fn);
    return () => guc.disconnect(id);
}

export class Gizlenen {
    // kutu: gizlenecek parça; tut(): açık bir menü ya da panel var mı (varsa çubuk gizlenmez); ekran(): durduğu ekran
    constructor(kutu, tut, ekran) {
        this._pb = kutu;
        this._tut = tut;
        this._ekran = ekran;
        this._tetik = new St.Widget({reactive: true, visible: false, name: 'win11WinTetik'});
        this._tetik.connect('enter-event', () => {
            this.goster();
            return Clutter.EVENT_PROPAGATE;
        });
        Main.layoutManager.addChrome(this._tetik);
        // Bulanıklık kutuda durur: GNOME çubuğun kendisini ayrı katmana çizer, efekt orada arkasını göremez
        try {
            this._bulanik = new Shell.BlurEffect({mode: Shell.BlurMode.BACKGROUND, radius: 40});
            this._pb.add_effect_with_name('win11-win-blur', this._bulanik);
        } catch (e) {
            logError(e, 'Windows11: bulanıklık');
        }
    }

    // gizlenmiş çubuğun arkası boşuna bulanıklaştırılmaz
    _bulanikAc() {
        if (this._bulanik)
            this._bulanik.enabled = conf.bulanik !== false && !tasarruf() && !Main.sessionMode.isLocked && this._pb.opacity > 0;
    }

    _gizlenme(on, m) {
        const lm = Main.layoutManager;
        if (on !== !!this._gizli_) {
            this._gizli_ = on;
            lm._untrackActor(this._pb);
            lm._trackActor(this._pb, {affectsStruts: !on, trackFullscreen: true});
            lm._untrackActor(this._tetik);
            lm._trackActor(this._tetik, {trackFullscreen: on});
        }
        this._tetik.visible = on;
        if (on) {
            const y = yan(), d = dikey();
            this._tetik.set_size(d ? 2 : m.width, d ? m.height : 2);
            this._tetik.set_position(m.x + (y === 'sag' ? m.width - 2 : 0), m.y + (y === 'alt' ? m.height - 2 : 0));
        }
        this._bekleme(false);
        this._sakli = false;
        this._pb.remove_all_transitions();
        this._pb.set({translation_x: 0, translation_y: 0, opacity: 255});
        this._bulanikAc();
        Shell.util_set_hidden_from_pick(this._pb, false);
        if (on)
            this._bekleme(true);
    }

    goster() {
        if (!this._gizli_)
            return;
        if (this._sakli) {
            this._sakli = false;
            Shell.util_set_hidden_from_pick(this._pb, false);
            this._pb.remove_all_transitions();
            this._pb.opacity = 255;
            this._bulanikAc();
            this._pb.ease({translation_x: 0, translation_y: 0, duration: 180, mode: AM.EASE_OUT_QUINT});
        }
        this._bekleme(true);
    }

    // görünürken fare çubuktan ayrılıp menüler kapanınca gizle
    _bekleme(on) {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
        if (!on)
            return;
        let bos = 0;
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
            const [x, y] = global.get_pointer();
            const mesgul = cubukta(x, y, this._ekran()) || Main.overview.visible || Main.panel.menuManager.activeMenu || this._tut();
            bos = mesgul ? 0 : bos + 1;
            if (bos < 3)
                return GLib.SOURCE_CONTINUE;
            this._id = 0;
            this._sakla();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sakla() {
        this._sakli = true;
        // görünmezken tıklamaları da tutmasın (yandaki ekrana taşar)
        Shell.util_set_hidden_from_pick(this._pb, true);
        this._pb.remove_all_transitions();
        this._pb.ease({...kayma(kalinlik()), duration: 180, mode: AM.EASE_IN_QUAD, onComplete: () => {
            if (this._sakli) {
                this._pb.opacity = 0;
                this._bulanikAc();
            }
        }});
    }
}

export class Cubuk extends Gizlenen {
    constructor(tut) {
        super(Main.layoutManager.panelBox, tut, () => Main.layoutManager.primaryMonitor);
        this._koyu = true;
        // dikey panelin boyu ekran kadar: GNOME'un köşe engelleri fareyi yandaki ekrana geçirmez olmasın
        const lm = Main.layoutManager;
        this._engel = Object.getOwnPropertyDescriptor(lm, '_updatePanelBarrier');
        lm._updatePanelBarrier = () => (this._dikey ? lm._destroyPanelBarrier()
            : (this._engel?.value ?? Object.getPrototypeOf(lm)._updatePanelBarrier).call(lm));
        this._kose = [[this._pb, this._pb.connect('notify::allocation', () => this._koseler())],
            [lm, lm.connect('hot-corners-changed', () => this._koseler())]];
        this._ov = Main.overview.connect('showing', () => this.goster());
        // Genel Bakış açılıp kapanırken GNOME çubuğun satır içi biçimini siler: seçilen saydamlık geri konur
        this._bicim = '';
        this._bicimId = Main.panel.connect('notify::style', () => this._bicimKoy());
    }

    _koseler() {
        if (this._dikey)
            Main.layoutManager.hotCorners.forEach(c => c?.setBarrierSize(kalinlik()));
    }

    // GNOME panelinin yerleştirme işlevi: yalnız dikey çubukta bizimki
    _kanca(on) {
        if (on === !!this._eskiYer)
            return;
        const pr = Object.getPrototypeOf(Main.panel), g = pr[Gi.gobject_prototype_symbol];
        if (on) {
            const eski = this._eskiYer = pr.vfunc_allocate, bu = this;
            g[Gi.hook_up_vfunc_symbol]('allocate', function (box) {
                if (bu._dikey && this === Main.panel)
                    bu._dagit(this, box);
                else
                    eski.call(this, box);
            });
        } else {
            g[Gi.hook_up_vfunc_symbol]('allocate', this._eskiYer);
            this._eskiYer = null;
        }
    }

    _dagit(p, box) {
        p.set_allocation(box);
        const W = box.x2 - box.x1, H = box.y2 - box.y1;
        const sag = Math.min(H, p._rightBox.get_preferred_height(W)[1]);
        const sol = Math.min(H - sag, p._leftBox.get_preferred_height(W)[1]);
        const c = new Clutter.ActorBox();
        for (const [k, y1, y2] of [[p._leftBox, 0, sol], [p._centerBox, sol, sol], [p._rightBox, H - sag, H]]) {
            [c.x1, c.y1, c.x2, c.y2] = [0, y1, W, y2];
            k.allocate(c);
        }
    }

    koyu(v) {
        this._koyu = v;
        this._stil();
    }

    _stil() {
        const renk = mod.on ? '16, 16, 16' : this._koyu ? '28, 28, 32' : '238, 241, 246';
        this._bicim = Main.sessionMode.isLocked || !secilmis() ? ''
            : `background-color: rgba(${renk}, ${(1 - saydamlik() / 100).toFixed(2)});${conf.saydam > 90 ? ' box-shadow: none;' : ''}`;
        this._bicimKoy();
        this._bulanikAc();
        if (this._bulanik) {
            // koyuda arkası biraz karartılır; çubuk saydamlaştıkça karartma da azalır
            this._bulanik.brightness = this._koyu ? 0.75 + 0.25 * saydamlik(true) / 100 : 1;
        }
    }

    // GNOME'un koyduğu geçiş süresi kalır, yanına bizimki eklenir (aynıysa dokunulmaz: döngü olmaz)
    _bicimKoy() {
        const p = Main.panel, simdi = p.get_style() ?? '';
        const gecis = simdi.match(/transition-duration:[^;]*/)?.[0];
        const iste = (gecis ? `${gecis};` : '') + this._bicim;
        if (iste !== simdi)
            p.set_style(iste || null);
    }

    // yer ve boy; ayar, ekran ya da kilit durumu değişince
    uygula() {
        const p = Main.panel, pb = this._pb, m = Main.layoutManager.primaryMonitor;
        if (!m)
            return;
        const kilitli = Main.sessionMode.isLocked, d = this._dikey = !kilitli && dikey(), k = kalinlik();
        this._kanca(d);
        const yon = d ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        for (const b of [p._leftBox, p._rightBox])
            b.orientation = yon;
        this._simgeler(d);
        for (const y of YANLAR)
            p[!kilitli && y === yan() ? 'add_style_class_name' : 'remove_style_class_name'](`yan-${y}`);
        p[d ? 'add_style_class_name' : 'remove_style_class_name']('dikey');
        this._stil();
        if (kilitli) {
            p.set_height(-1);
            Main.layoutManager._updateBoxes();
        } else {
            p.set_height(d ? m.height : k);
            pb.set_size(d ? k : m.width, d ? m.height : k);
            pb.set_position(m.x + (yan() === 'sag' ? m.width - k : 0), m.y + (yan() === 'alt' ? m.height - k : 0));
        }
        this._gizlenme(!kilitli && !!conf.gizle, m);
        this.menuler();
        this._koseler();
    }

    // sistem simgeleri (ağ, ses, pil) dikeyde alt alta
    _simgeler(d) {
        const qs = Main.panel.statusArea.quickSettings, k = qs?._indicators;
        if (!k || !d && !this._simgeDikey)
            return;
        this._simgeDikey = d;
        const yon = d ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        k.set({orientation: yon, x_align: d ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL});
        for (const c of k.get_children()) {
            if (c instanceof St.BoxLayout) {
                c.orientation = yon;
                c.get_children().forEach(i => (i.x_align = d ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL));
            }
        }
    }

    // panel menüleri çubuğun hangi yanında açılacak (geç eklenenler için yeniden çağrılır)
    menuler() {
        this._simgeler(!!this._dikey);
        const y = this._dikey ? menuYani() : St.Side.TOP;       // yatayda GNOME yer yoksa kendisi yukarı açar
        for (const b of Object.values(Main.panel.statusArea)) {
            const m = b?.menu;
            if (!m?._boxPointer)
                continue;
            m.box?.[this._dikey ? 'add_style_class_name' : 'remove_style_class_name']('win-yan');
            if (m._boxPointer._userArrowSide !== y)
                m._boxPointer.updateArrowSide(y);
            if (!m._winIzli) {
                m._winIzli = true;
                m.connectObject('open-state-changed', (o, acik) => acik && this.goster(), this._tetik);
            }
        }
    }

    destroy() {
        const p = Main.panel, lm = Main.layoutManager;
        Main.overview.disconnect(this._ov);
        p.disconnect(this._bicimId);
        this._pb.remove_effect_by_name('win11-win-blur');
        this._kose.forEach(([o, id]) => o.disconnect(id));
        this._gizlenme(false);
        this._dikey = false;
        this._kanca(false);
        this._simgeler(false);
        for (const b of [p._leftBox, p._rightBox])
            b.orientation = Clutter.Orientation.HORIZONTAL;
        for (const c of ['dikey', ...YANLAR.map(y => `yan-${y}`)])
            p.remove_style_class_name(c);
        p.set_style(null);
        p.set_height(-1);
        for (const b of Object.values(p.statusArea)) {
            if (b?.menu?._winIzli) {
                b.menu._boxPointer?.updateArrowSide(St.Side.TOP);
                b.menu.box?.remove_style_class_name('win-yan');
                delete b.menu._winIzli;
            }
        }
        this._tetik.destroy();
        delete lm._updatePanelBarrier;
        if (this._engel)
            Object.defineProperty(lm, '_updatePanelBarrier', this._engel);
        lm._updatePanelBarrier();
    }
}
