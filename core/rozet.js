// Uygulama simgelerindeki sayı ve ilerleme: uygulamanın kendi bildirdiği (Unity LauncherEntry: dosya kopyalama,
// indirme, okunmamış ileti) ve okunmamış bildirimlerin sayısı.
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ARAYUZ = 'com.canonical.Unity.LauncherEntry';

export class Rozetler {
    // degisti(): düğmeler yeniden yazılsın
    constructor(degisti) {
        this._degisti = degisti;
        this._kayit = new Map();            // uygulama kimliği → {kim, count, progress…}
        const bus = this._bus = Gio.DBus.session, B = Gio.DBusSignalFlags.NONE;
        this._abone = [
            bus.signal_subscribe(null, ARAYUZ, 'Update', null, null, B, (b, kim, yol, a, ad, p) => this._guncelle(kim, p)),
            // uygulama kapanınca (ya da çökünce) yarım kalan çubuğu kalmasın
            bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged', '/org/freedesktop/DBus', null, B,
                (b, kim, yol, a, ad, p) => {
                    const [isim, , yeni] = p.deepUnpack();
                    if (!yeni && [...this._kayit].filter(([, k]) => k.kim === isim).map(([id]) => this._kayit.delete(id)).length)
                        degisti();
                }),
        ];
    }

    _guncelle(kim, p) {
        if (p.get_type_string() !== '(sa{sv})')
            return;
        const [uri, d] = p.deepUnpack();
        const id = decodeURIComponent(uri.replace(/^application:\/\//, ''));
        const k = this._kayit.get(id) ?? {};
        k.kim = kim;
        for (const [ad, v] of Object.entries(d))
            k[ad] = v.deepUnpack();
        this._kayit.set(id, k);
        this._degisti();
    }

    // {sayi, ilerleme}: sayı yoksa 0, ilerleme yoksa null
    al(app) {
        const k = this._kayit.get(app.get_id());
        const sayi = k?.['count-visible'] && k.count > 0 ? Number(k.count)
            : Main.messageTray.getSources().reduce((t, s) => t + ((s.app ?? s._app) === app ? s.unseenCount ?? 0 : 0), 0);
        const p = k?.['progress-visible'] ? Number(k.progress) : NaN;
        return {sayi, ilerleme: Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : null};
    }

    destroy() {
        this._abone.forEach(a => this._bus.signal_unsubscribe(a));
    }
}
