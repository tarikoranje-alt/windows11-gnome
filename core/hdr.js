// Super+Alt+B: HDR'yi destekleyen ekranlarda aç / kapat (GNOME Ayarlar'ın yaptığı çağrının aynısı).
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {cev} from './dil.js';

const AD = 'org.gnome.Mutter.DisplayConfig', YOL = '/org/gnome/Mutter/DisplayConfig';
const OLAGAN = 0, HDR = 1, KALICI = 2;

const cagir = (islev, arg) => new Promise((ok, hata) => Gio.DBus.session.call(AD, YOL, AD, islev, arg, null, Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
    try {
        ok(c.call_finish(r));
    } catch (e) {
        hata(e);
    }
}));

// GetCurrentState yanıtından ApplyMonitorsConfig değişkeni; hiçbir ekran desteklemiyorsa null
export function hdrDuzeni(durum, yontem = KALICI) {
    const [seri, ekranlar, mantiksal, ozellik] = durum.recursiveUnpack();
    const mod = new Map(), renk = new Map();
    let var_ = false;
    for (const [[ad], modlar, o] of ekranlar) {
        mod.set(ad, modlar.find(m => m[6]['is-current'])?.[0]);
        renk.set(ad, [o['color-mode'] ?? OLAGAN, (o['supported-color-modes'] ?? []).includes(HDR)]);
        var_ ||= renk.get(ad)[1];
    }
    if (!var_)
        return null;
    const ac = ![...renk.values()].some(([r, d]) => d && r === HDR);
    const l = mantiksal.map(([x, y, olcek, donus, asil, ek]) => [x, y, olcek, donus, asil, ek.map(([ad]) => [ad, mod.get(ad),
        renk.get(ad)[1] ? {'color-mode': new GLib.Variant('u', ac ? HDR : OLAGAN)} : {}])]);
    const p = ozellik['layout-mode'] ? {'layout-mode': new GLib.Variant('u', ozellik['layout-mode'])} : {};
    return {ac, arg: new GLib.Variant('(uua(iiduba(ssa{sv}))a{sv})', [seri, yontem, l, p])};
}

export async function hdr() {
    const goster = yazi => {
        const o = Main.osdWindowManager, ic = new Gio.ThemedIcon({name: 'video-display-symbolic'});
        o.showAll ? o.showAll(ic, yazi, null, null) : o.show(-1, ic, yazi, null, null);
    };
    try {
        const d = hdrDuzeni(await cagir('GetCurrentState', null));
        if (!d) {
            goster(cev('Bu ekran HDR desteklemiyor'));
            return;
        }
        await cagir('ApplyMonitorsConfig', d.arg);
        goster(d.ac ? cev('HDR açık') : cev('HDR kapalı'));
    } catch (e) {
        logError(e, 'Windows11: HDR');
        goster(cev('HDR değiştirilemedi'));
    }
}
