// Pencere açılış/kapanış animasyonları: Windows'taki gibi kısa, hafif büyüyerek.
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const AM = Clutter.AnimationMode;
const asilEase = Clutter.Actor.prototype.ease;

export class Animasyonlar {
    constructor() {
        this._wm = global.window_manager;
        this._ids = [];
        this._durdurulan = [];
        // GNOME'un kendi işleyicilerini beklet; ikisi de bulunamazsa hiçbir şeye dokunma
        for (const ad of ['map', 'destroy']) {
            const id = GObject.signal_handler_find(this._wm, {signalId: ad});
            if (id) {
                GObject.signal_handler_block(this._wm, id);
                this._durdurulan.push(id);
            }
        }
        if (this._durdurulan.length === 2) {
            this._ids = [this._wm.connect('map', (wm, a) => this._ac(wm, a)),
                this._wm.connect('destroy', (wm, a) => this._kapat(wm, a))];
        } else {
            this._birak();
        }
    }

    _birak() {
        this._durdurulan.forEach(id => GObject.signal_handler_unblock(this._wm, id));
        this._durdurulan = [];
    }

    // GNOME'un bir sonraki ease çağrısının yerine bizimki geçer, gerisi onda kalır.
    // Dönen işlev, GNOME hiç canlandırmadıysa (animasyonlar kapalı) yamayı kaldırır: kalırsa küçültmeye karışır.
    _degistir(actor, fn) {
        const yama = actor.ease = p => {
            delete actor.ease;
            try {
                return fn(p);
            } catch (e) {
                logError(e, 'Windows11');
                return asilEase.call(actor, p);
            }
        };
        return () => {
            if (actor.ease === yama)
                delete actor.ease;
        };
    }

    _ac(wm, actor) {
        const tur = actor.meta_window?.get_window_type();
        const pencere = tur === Meta.WindowType.NORMAL;
        let birak = null;
        if (pencere || tur === Meta.WindowType.DIALOG || tur === Meta.WindowType.MODAL_DIALOG) {
            birak = this._degistir(actor, p => {
                actor.set_pivot_point(0.5, 0.5);
                actor.set({scale_x: 0.94, scale_y: 0.94, translation_y: pencere ? 16 : 0, opacity: 0});
                actor.ease({opacity: 255, duration: 140, mode: AM.EASE_OUT_QUAD});
                return asilEase.call(actor, {scale_x: 1, scale_y: 1, translation_y: 0,
                    duration: 260, mode: AM.EASE_OUT_QUINT, onStopped: p.onStopped});
            });
        }
        // eşzamansız: canlandırma, Genel Bakış'ın kapanması beklendikten sonra başlar
        Promise.resolve(Main.wm._mapWindow(wm, actor)).catch(e => logError(e, 'Windows11')).finally(() => birak?.());
    }

    _kapat(wm, actor) {
        let birak = null;
        if (actor.meta_window?.get_window_type() === Meta.WindowType.NORMAL) {
            birak = this._degistir(actor, p => asilEase.call(actor, {opacity: 0, scale_x: 0.95, scale_y: 0.95, translation_y: 10,
                duration: 160, mode: AM.EASE_OUT_QUAD, onStopped: p.onStopped}));
        }
        try {
            Main.wm._destroyWindow(wm, actor);
        } finally {
            birak?.();
        }
    }

    destroy() {
        this._ids.forEach(id => this._wm.disconnect(id));
        this._birak();
    }
}
