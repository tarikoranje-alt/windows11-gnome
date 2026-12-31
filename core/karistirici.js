// Ses karıştırıcı: Hızlı Ayarlar'daki ses sayfasında, ses çıkaran her uygulama için ayrı sürgü.
import Clutter from 'gi://Clutter';
import Gvc from 'gi://Gvc';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as Volume from 'resource:///org/gnome/shell/ui/status/volume.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';
import {uygAd, uygSimge} from './win-ortak.js';
import {cev} from './dil.js';

const ORTA = Clutter.ActorAlign.CENTER;
const AYAR = /org\.gnome\.VolumeControl|pavucontrol|org\.gnome\.Settings/;

function uygulama(akis) {
    const sys = Shell.AppSystem.get_default(), id = akis.application_id ?? '';
    return id && (sys.lookup_app(`${id}.desktop`) ?? sys.lookup_app(id)) ||
        sys.get_running().find(a => a.get_name().toLowerCase() === (akis.name ?? '').toLowerCase()) || null;
}

export class Karistirici {
    // oge: Hızlı Ayarlar'daki ses sürgüsü (menüsünü GNOME yalnız birden çok çıkış varken açar)
    constructor(oge) {
        this._oge = oge;
        this._k = Volume.getMixerControl();
        this._satir = new Map();
        this._baslik = new PopupMenu.PopupSeparatorMenuItem(cev('Ses karıştırıcı'));
        this._bolum = new PopupMenu.PopupMenuSection();
        this._bos = new PopupMenu.PopupMenuItem(cev('Şu an ses çıkaran uygulama yok.'), {reactive: false, can_focus: false});
        this._bolum.addMenuItem(this._bos);
        const yer = oge.menu._getMenuItems().indexOf(oge._deviceSection) + 1;
        oge.menu.addMenuItem(this._baslik, yer);
        oge.menu.addMenuItem(this._bolum, yer + 1);
        this._acId = oge.connect('notify::menu-enabled', () => this._ac());
        this._ids = [this._k.connect('stream-added', (k, id) => this._ekle(id)), this._k.connect('stream-removed', (k, id) => this._cikar(id))];
        for (const a of this._k.get_sink_inputs() ?? [])
            this._ekle(a.id);
        this._ac();
    }

    _ac() {
        if (!this._oge.menuEnabled)
            this._oge.menuEnabled = true;
    }

    _ekle(id) {
        const a = this._k.lookup_stream_id(id);
        if (!(a instanceof Gvc.MixerSinkInput) || a.is_event_stream || a.is_virtual || AYAR.test(a.application_id ?? '') || this._satir.has(id))
            return;
        const app = uygulama(a), ad = app ? uygAd(app) : a.name || a.description || cev('Uygulama');
        const oge = new PopupMenu.PopupBaseMenuItem({activate: false, hover: false, style_class: 'win-karis'});
        const sus = new St.Button({style_class: 'win-pano-ikon', can_focus: true, y_align: ORTA, accessible_name: cev('Sesi kapat ya da aç'),
            child: app ? uygSimge(app, 20) : new St.Icon({icon_name: 'audio-x-generic-symbolic', icon_size: 20})});
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true, style_class: 'win-karis-ic'});
        const l = new St.Label({text: ad, style_class: 'win-row-title'});
        l.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        const s = new Slider(0);
        s.accessible_name = ad;
        v.add_child(l);
        v.add_child(s);
        oge.add_child(sus);
        oge.add_child(v);
        const norm = this._k.get_vol_max_norm();
        let bizden = false;
        const oku = () => {
            bizden = true;
            s.value = a.is_muted ? 0 : Math.min(1, a.volume / norm);
            bizden = false;
            sus.opacity = a.is_muted ? 100 : 255;
        };
        s.connect('notify::value', () => {
            if (bizden)
                return;
            if (a.is_muted !== s.value < 0.005)
                a.change_is_muted(s.value < 0.005);
            if (a.set_volume(Math.round(s.value * norm)))
                a.push_volume();
        });
        sus.connect('clicked', () => a.change_is_muted(!a.is_muted));
        const ids = ['notify::volume', 'notify::is-muted'].map(o => a.connect(o, oku));
        oku();
        this._bolum.addMenuItem(oge);
        this._satir.set(id, () => {
            ids.forEach(o => a.disconnect(o));
            oge.destroy();
        });
        this._bos.visible = false;
    }

    _cikar(id) {
        this._satir.get(id)?.();
        this._satir.delete(id);
        this._bos.visible = !this._satir.size;
    }

    destroy() {
        this._ids.forEach(id => this._k.disconnect(id));
        this._oge.disconnect(this._acId);
        [...this._satir.values()].forEach(sil => sil());
        this._baslik.destroy();
        this._bolum.destroy();
        this._oge.menuEnabled = this._oge._deviceItems.size > 1;
    }
}
