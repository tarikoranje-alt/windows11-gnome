// Başlat'taki klasörler: sabitlenmiş bir simgeyi ötekinin üstüne bırakınca oluşur.
// Kayıt: conf.klasorler = [{ad, uyg: [kimlik…], yer}] (yer: ızgaradaki sıra)
import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import {conf, confYaz, uygSimge} from './win-ortak.js';
import {cev} from './dil.js';

const V = Clutter.Orientation.VERTICAL, ORTA = Clutter.ActorAlign.CENTER;
const uyg = id => Shell.AppSystem.get_default().lookup_app(id);

export const klasorlu = StartMenu => class extends StartMenu {
    // elle bozulmuş kayıt ve kaldırılmış uygulamalar ayıklanır; tek uygulama kalan klasör dağılır
    _klasorler() {
        return conf.klasorler.filter(k => Array.isArray(k?.uyg)).map(k => ({ad: `${k.ad ?? ''}`, yer: k.yer | 0, uyg: k.uyg.filter(i => typeof i === 'string' && uyg(i))}))
            .filter(k => k.uyg.length > 1);
    }

    _klasorYaz(l) {
        confYaz({klasorler: l.filter(k => k.uyg.length > 1)});
        // sürükleme bitmeden ızgara yıkılmasın
        this._sonra(() => this._pinnedDoldur());
    }

    // sabitlenenler: klasöre girenler ayrıca görünmez
    _pinnedOgeler() {
        const l = this._klasorler(), icinde = new Set(l.flatMap(k => k.uyg));
        const o = this._pinnedApps(icinde).map(app => this._birakilir(this._tile(app), app));
        for (const k of [...l].sort((a, b) => a.yer - b.yer))
            o.splice(Math.min(k.yer, o.length), 0, this._klasorKutu(k, l));
        return o.slice(0, 18);
    }

    // üstüne başka uygulama bırakılabilen kutucuk
    _birakilir(b, app) {
        Object.assign(b._delegate, {
            handleDragOver: src => {
                if (!src?.app || src.app === app)
                    return DND.DragMotionResult.CONTINUE;
                this._vurgu(b);
                return DND.DragMotionResult.COPY_DROP;
            },
            acceptDrop: src => {
                if (!src?.app || src.app === app)
                    return false;
                const id = src.app.get_id(), l = this._klasorler().map(k => ({...k, uyg: k.uyg.filter(i => i !== id)}));
                l.push({ad: '', uyg: [app.get_id(), id], yer: this._ogeler.indexOf(b)});
                this._klasorYaz(l);
                return true;
            },
        });
        return b;
    }

    _vurgu(b) {
        if (this._vurgulu === b)
            return;
        this._vurgulu?.remove_style_class_name('hedef');
        this._vurgulu = b;
        b?.add_style_class_name('hedef');
        b?.connectObject('destroy', () => (this._vurgulu = null), this._home);
    }

    _klasorKutu(k, l) {
        const b = new St.Button({style_class: 'win-app-tile', can_focus: true, button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE});
        const v = new St.BoxLayout({orientation: V, style_class: 'win-tile-box'});
        const g = new St.Widget({style_class: 'win-klasor-simge', layout_manager: new Clutter.GridLayout({column_spacing: 2, row_spacing: 2}), x_align: ORTA, width: 36, height: 36});
        k.uyg.slice(0, 4).forEach((i, n) => g.layout_manager.attach(uygSimge(uyg(i), 14), n % 2, n >> 1, 1, 1));
        v.add_child(g);
        const ad = new St.Label({text: k.ad || cev('Klasör'), style_class: 'win-tile-label', x_align: ORTA});
        ad.clutter_text.ellipsize = 3;
        v.add_child(ad);
        b.set_child(v);
        b.connect('clicked', (a, dugme) => {
            if (dugme !== 3) {
                this._klasorAc(k, l);
                return;
            }
            const [x, y] = global.get_pointer();
            this._win.sagTik.ac(x, y, [
                {ad: cev('Aç'), simge: 'folder-open-symbolic', fn: () => this._klasorAc(k, l)},
                {ad: cev('Klasörü dağıt'), simge: 'edit-clear-symbolic', fn: () => this._klasorYaz(l.filter(o => o !== k))},
            ]);
        });
        b._delegate = {
            handleDragOver: src => {
                if (!src?.app)
                    return DND.DragMotionResult.CONTINUE;
                this._vurgu(b);
                return DND.DragMotionResult.COPY_DROP;
            },
            acceptDrop: src => {
                if (!src?.app)
                    return false;
                const id = src.app.get_id();
                l.forEach(o => (o.uyg = o.uyg.filter(i => i !== id)));
                k.uyg.push(id);
                this._klasorYaz(l);
                return true;
            },
        };
        return b;
    }

    // klasörün içi: menünün üstünde açılan sayfa; adı yerinde değişir
    _klasorAc(k, l) {
        this._klasorSayfa?.destroy();
        const s = this._klasorSayfa = new St.BoxLayout({orientation: V, x_expand: true, y_expand: true, style_class: 'win-start-page'});
        s.connect('destroy', () => (this._klasorSayfa = null));
        this._pages.add_child(s);
        const ust = new St.BoxLayout({style_class: 'win-start-header', x_expand: true});
        const geri = new St.Button({style_class: 'win-geri', can_focus: true, accessible_name: cev('Geri'), y_align: ORTA,
            child: new St.Icon({icon_name: 'go-previous-symbolic', icon_size: 16})});
        const kapat = () => {
            this._show('home');
            this._pinnedDoldur();
            this._sonra(() => this._klasorSayfa?.destroy());
        };
        geri.connect('clicked', kapat);
        const ad = new St.Entry({text: k.ad, hint_text: cev('Klasöre ad ver'), style_class: 'win-pano-giris win-klasor-ad', can_focus: true, x_expand: true});
        const yaz = () => {
            if (ad.text.trim() === k.ad)
                return;
            k.ad = ad.text.trim();
            confYaz({klasorler: l});
        };
        ad.clutter_text.connect('activate', () => {
            yaz();
            kapat();
        });
        ad.clutter_text.connect('key-focus-out', yaz);
        ust.add_child(geri);
        ust.add_child(ad);
        s.add_child(ust);
        const izgara = new St.BoxLayout({orientation: V, style_class: 'win-start-grid'});
        s.add_child(izgara);
        this._izgarala(izgara, k.uyg.map(i => {
            const app = uyg(i), b = this._tile(app);
            b.klasordenCikar = () => {
                k.uyg = k.uyg.filter(o => o !== i);
                this._klasorYaz(l);
                k.uyg.length > 1 ? this._klasorAc(k, l) : kapat();
            };
            return b;
        }));
        this._show(null);
        s.show();
        s.opacity = 0;
        s.ease({opacity: 255, duration: 160});
        this._page = 'klasor';
        geri.grab_key_focus();
    }

    // klasörün içindeki uygulamanın menüsüne eklenen satır
    _tileMenu(b, app) {
        if (b.klasordenCikar)
            this._win.uygMenu(app, null, null, [{ad: cev('Klasörden çıkar'), simge: 'edit-undo-symbolic', fn: b.klasordenCikar}, null]);
        else
            super._tileMenu(b, app);
    }

    _klasorKapat() {
        this._klasorSayfa?.destroy();
    }
};
