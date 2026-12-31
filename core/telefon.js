// Telefon Bağlantısı widget'ı: GSConnect eklentisi ya da KDE Connect üzerinden telefonun pili ve kısa işler.
// Kendisi ağa çıkmaz, yalnız bu ikisinin D-Bus'ta sunduğu telefonları gösterir.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {cev, yuzde} from './dil.js';

const ORTA = Clutter.ActorAlign.CENTER, V = Clutter.Orientation.VERTICAL;
const GS = 'org.gnome.Shell.Extensions.GSConnect', GS_YOL = '/org/gnome/Shell/Extensions/GSConnect', GS_UUID = 'gsconnect@andyholmes.github.io';
const KDE = 'org.kde.kdeconnect', KDE_YOL = '/modules/kdeconnect';

const cagir = (ad, yol, arayuz, islev, arg, iptal) => new Promise((ok, hata) =>
    Gio.DBus.session.call(ad, yol, arayuz, islev, arg, null, Gio.DBusCallFlags.NO_AUTO_START, 4000, iptal, (c, r) => {
        try {
            ok(c.call_finish(r).recursiveUnpack());
        } catch (e) {
            hata(e);
        }
    }));

// [{ad, bagli, pil, sarj, isler: {cal, pano, dosya, gez}}]
async function gsconnect(iptal) {
    const [nesneler] = await cagir(GS, GS_YOL, 'org.freedesktop.DBus.ObjectManager', 'GetManagedObjects', null, iptal);
    const l = [];
    for (const [yol, a] of Object.entries(nesneler)) {
        const d = a[`${GS}.Device`];
        if (!d?.Paired)
            continue;
        const [eylem] = await cagir(GS, yol, 'org.gtk.Actions', 'DescribeAll', null, iptal);
        const is = ad => (eylem[ad]?.[0] ? () => cagir(GS, yol, 'org.gtk.Actions', 'Activate', new GLib.Variant('(sava{sv})', [ad, [], {}]), null) : null);
        const pil = eylem.battery?.[2]?.[0];
        l.push({ad: d.Name, bagli: d.Connected, pil: pil?.[2] >= 0 ? pil[2] : null, sarj: !!pil?.[0],
            isler: {cal: is('ring'), pano: is('clipboardPush'), dosya: is('share'), gez: is('mount')}});
    }
    return l;
}

async function kdeconnect(iptal) {
    const [kimlik] = await cagir(KDE, KDE_YOL, `${KDE}.daemon`, 'devices', new GLib.Variant('(bb)', [false, true]), iptal);
    const l = [];
    for (const k of kimlik) {
        const yol = `${KDE_YOL}/devices/${k}`;
        const hepsi = async (alt, arayuz) => {
            try {
                return (await cagir(KDE, yol + alt, 'org.freedesktop.DBus.Properties', 'GetAll', new GLib.Variant('(s)', [arayuz]), iptal))[0];
            } catch {
                return {};
            }
        };
        const d = await hepsi('', `${KDE}.device`), p = await hepsi('/battery', `${KDE}.device.battery`);
        const is = (alt, islev) => () => cagir(KDE, `${yol}/${alt}`, `${KDE}.device.${alt}`, islev, null, null);
        l.push({ad: d.name ?? k, bagli: !!d.isReachable, pil: p.charge >= 0 ? p.charge : null, sarj: !!p.isCharging,
            isler: {cal: is('findmyphone', 'ring'), pano: is('clipboard', 'sendClipboard'), gez: is('sftp', 'startBrowsing')}});
    }
    return l;
}

// ikisinden hangisi çalışıyorsa; hiçbiri yoksa null
export async function telefonlar(iptal) {
    const [adlar] = await cagir('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames', null, iptal);
    if (adlar.includes(GS))
        return gsconnect(iptal);
    if (adlar.includes(KDE))
        return kdeconnect(iptal);
    return null;
}

function yazi(text, o = {}) {
    const l = new St.Label({text, ...o});
    l.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
    return l;
}

export function telefonKur(ic, w, pano) {
    const iptal = new Gio.Cancellable(), yer = new St.BoxLayout({orientation: V, style_class: 'win-pano-sutun', x_expand: true});
    ic.add_child(yer);
    const dugme = (label, fn) => {
        const b = new St.Button({style_class: 'win-start-more', label, can_focus: true, x_align: Clutter.ActorAlign.START});
        b.connect('clicked', fn);
        return b;
    };
    const kart = t => {
        const k = new St.BoxLayout({orientation: V, style_class: 'win-pano-olcum'});
        const b = new St.BoxLayout({style_class: 'win-row-box'});
        b.add_child(new St.Icon({icon_name: 'phone-symbolic', icon_size: 24, y_align: ORTA}));
        const s = new St.BoxLayout({orientation: V, x_expand: true});
        s.add_child(new St.Label({text: t.ad, style_class: 'win-row-title'}));
        s.add_child(new St.Label({style_class: 'win-row-sub', text: !t.bagli ? cev('Bağlı değil')
            : t.pil === null ? cev('Bağlı') : t.sarj ? cev('Pil {0}, şarj oluyor', yuzde(t.pil)) : cev('Pil {0}', yuzde(t.pil))}));
        b.add_child(s);
        k.add_child(b);
        const satir = new St.BoxLayout({style_class: 'win-pano-tuslar'});
        for (const [ad, simge, is] of [[cev('Telefonu çaldır'), 'find-location-symbolic', t.isler.cal], [cev('Panoyu gönder'), 'edit-paste-symbolic', t.isler.pano],
            [cev('Dosya gönder'), 'document-send-symbolic', t.isler.dosya], [cev('Dosyalarına göz at'), 'folder-remote-symbolic', t.isler.gez]]) {
            if (!t.bagli || !is)
                continue;
            const d = new St.Button({style_class: 'win-pano-ikon', can_focus: true, accessible_name: ad, child: new St.Icon({icon_name: simge, icon_size: 16})});
            d.connect('notify::hover', () => pano.win.tooltip(d, ad, d.hover));
            d.connect('clicked', () => {
                pano.close();
                is().catch(e => Main.notifyError(cev('Telefona ulaşılamadı'), e.message));
            });
            satir.add_child(d);
        }
        k.add_child(satir);
        return k;
    };
    const tara = async () => {
        let l;
        try {
            l = await telefonlar(iptal);
        } catch (e) {
            if (!iptal.is_cancelled())
                console.warn(`Windows11: telefon: ${e.message}`);
            return;
        }
        if (iptal.is_cancelled())
            return;
        yer.destroy_all_children();
        l?.forEach(t => yer.add_child(kart(t)));
        if (l?.length)
            return;
        yer.add_child(yazi(l ? cev('Eşleşmiş telefon yok. Telefonuna KDE Connect uygulamasını kur, aynı Wi-Fi\'dayken eşleştir.')
            : cev('Telefonun pilini görmek, dosya ve pano göndermek için GSConnect eklentisi gerekir.'), {style_class: 'win-row-sub'}));
        const kurulu = Main.extensionManager.lookup(GS_UUID);
        yer.add_child(l || kurulu ? dugme(cev('Eşleştir'), () => {
            pano.close();
            if (!kurulu)
                cagir('org.kde.kdeconnect', KDE_YOL, `${KDE}.daemon`, 'openConfiguration', null, null).catch(() => {});
            else
                Main.extensionManager.openExtensionPrefs(GS_UUID, '', {});
        }) : dugme(cev('GSConnect\'i kur'), () => {
            pano.close();
            // GNOME kendi onay penceresini gösterir, kullanıcı kabul etmeden bir şey kurulmaz
            Gio.DBus.session.call('org.gnome.Shell.Extensions', '/org/gnome/Shell/Extensions', 'org.gnome.Shell.Extensions', 'InstallRemoteExtension',
                new GLib.Variant('(s)', [GS_UUID]), null, Gio.DBusCallFlags.NONE, GLib.MAXINT32, null, null);
        }));
    };
    tara();
    let n = 0;
    return {saniye: () => ++n % 15 === 0 && tara(), kapan: () => iptal.cancel()};
}
