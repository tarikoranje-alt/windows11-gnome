// Odak oturumu: takvimin altındaki sayaç. Sürerken bildirimler susar; bitince eski haline döner.
// Bitiş anı ayar dosyasında durur: eklenti yenilense de oturum sürer, yarıda kalırsa bildirimler kapalı unutulmaz.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf, confYaz} from './win-ortak.js';
import {cev} from './dil.js';
import {sesCal} from './sesler.js';

const ORTA = Clutter.ActorAlign.CENTER, simdi = () => Math.floor(Date.now() / 1000);

export class Odak {
    // kap: takvim panelindeki kutu
    constructor(kap) {
        this._b = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._dk = conf.odakDk;
        const k = this.kutu = new St.BoxLayout({style_class: 'win-odak', x_expand: true});
        const dugme = (ad, simge, fn) => {
            const b = new St.Button({style_class: 'win-pano-ikon', can_focus: true, y_align: ORTA, accessible_name: ad, child: new St.Icon({icon_name: simge, icon_size: 14})});
            b.connect('clicked', fn);
            k.add_child(b);
            return b;
        };
        const degis = n => () => {
            this._dk = Math.max(5, Math.min(240, this._dk + n));
            confYaz({odakDk: this._dk});
            this._yaz();
        };
        this._eksi = dugme(cev('5 dakika azalt'), 'list-remove-symbolic', degis(-5));
        this._sure = new St.Label({y_align: ORTA, style_class: 'win-odak-sure'});
        k.add_child(this._sure);
        this._arti = dugme(cev('5 dakika ekle'), 'list-add-symbolic', degis(5));
        k.add_child(new St.Widget({x_expand: true}));
        this._bas = new St.Button({style_class: 'win-start-more', can_focus: true, y_align: ORTA});
        this._bas.connect('clicked', () => (this.acik ? this.bitir(false) : this.basla()));
        k.add_child(this._bas);
        kap.add_child(k);
        if (this.acik)
            this._say();
        this._yaz();
    }

    get acik() {
        return conf.odakBitis > 0;
    }

    basla() {
        // önceden zaten sessizdeyse bitince de sessiz kalır
        confYaz({odakBitis: simdi() + this._dk * 60, odakBildirim: this._b.get_boolean('show-banners')});
        this._b.set_boolean('show-banners', false);
        this._say();
        this._yaz();
    }

    _say() {
        this._id ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            if (simdi() >= conf.odakBitis) {
                this._id = 0;
                this.bitir(true);
                return GLib.SOURCE_REMOVE;
            }
            if (this.kutu.mapped)
                this._yaz();
            return GLib.SOURCE_CONTINUE;
        });
    }

    bitir(doldu) {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
        if (conf.odakBildirim)
            this._b.set_boolean('show-banners', true);
        confYaz({odakBitis: 0});
        this._yaz();
        if (doldu) {
            Main.notify(cev('Odak oturumu bitti'), cev('{0} dakika odaklandın. Kısa bir ara ver.', this._dk));
            sesCal('complete');
        }
    }

    _yaz() {
        const k = Math.max(0, conf.odakBitis - simdi()), a = this.acik;
        this._sure.text = a ? cev('Odak: {0} kaldı', `${Math.floor(k / 60)}:${`${k % 60}`.padStart(2, '0')}`) : cev('{0} dk', this._dk);
        this._eksi.visible = this._arti.visible = !a;
        this._bas.label = a ? cev('Oturumu bitir') : cev('Odaklan');
    }

    // kalici: görünüm kapanıyor (yalnız yenileniyorsa oturum sürer)
    destroy(kalici = false) {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
        if (kalici && this.acik)
            this.bitir(false);
        this.kutu.destroy();
    }
}
