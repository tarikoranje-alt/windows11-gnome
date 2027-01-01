// Windows görünümünün ortak parçaları: ayar dosyası, simge/ad eşlemesi, sağ tık menüsü.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import {cev} from './dil.js';

const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const CONF = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'windows.json']);

export const simgeYolu = ad => GLib.build_filenamev([HERE, 'simge', `${ad}.svg`]);
export const simge = ad => Gio.FileIcon.new(Gio.File.new_for_path(simgeYolu(ad)));

// uygulama kimliği → [simge, Windows'taki ad]
const UYGULAMALAR = {
    'org.gnome.Nautilus.desktop': ['klasor', 'Dosya Gezgini'],
    'org.gnome.Settings.desktop': ['ayarlar', 'Ayarlar'],
    'org.gnome.Software.desktop': ['magaza', 'Mağaza'],
    'org.gnome.Calculator.desktop': ['hesap', 'Hesap Makinesi'],
    'org.gnome.TextEditor.desktop': ['not-defteri', 'Not Defteri'],
    'org.gnome.Ptyxis.desktop': ['terminal', 'Terminal'],
    'org.gnome.SystemMonitor.desktop': ['gorev-yoneticisi', 'Görev Yöneticisi'],
    'org.gnome.Loupe.desktop': ['fotograf', 'Fotoğraflar'],
    'org.gnome.Calendar.desktop': ['takvim', 'Takvim'],
    'org.gnome.clocks.desktop': ['saat', 'Saat'],
    'org.gnome.Weather.desktop': ['hava', 'Hava Durumu'],
    'org.gnome.Snapshot.desktop': ['kamera', 'Kamera'],
    'org.gnome.Showtime.desktop': ['film', 'Filmler ve TV'],
    'org.gnome.Decibels.desktop': ['muzik', 'Medya Oynatıcı'],
    'org.gnome.Maps.desktop': ['harita', 'Haritalar'],
    'org.gnome.Contacts.desktop': ['kisiler', 'Kişiler'],
    'org.gnome.Papers.desktop': ['pdf'],
    'org.gnome.DiskUtility.desktop': ['disk', 'Disk Yönetimi'],
    'org.gnome.baobab.desktop': ['depolama', 'Depolama'],
    'org.gnome.Characters.desktop': ['karakter', 'Karakter Eşlem'],
    'org.gnome.Boxes.desktop': ['sanal'],
    'org.gnome.Connections.desktop': ['uzak', 'Uzak Masaüstü'],
    'org.gnome.SimpleScan.desktop': ['tarayici'],
    'org.gnome.font-viewer.desktop': ['yazi-tipi'],
    'org.gnome.Logs.desktop': ['gunluk', 'Olay Görüntüleyicisi'],
    'org.gnome.Yelp.desktop': ['yardim', 'Yardım'],
    'org.gnome.FileRoller.desktop': ['arsiv'],
    // Ubuntu, Zorin, Debian ve Mint'in eski / başka adlı uygulamaları
    'org.gnome.Terminal.desktop': ['terminal', 'Terminal'],
    'org.gnome.Console.desktop': ['terminal', 'Terminal'],
    'org.gnome.gedit.desktop': ['not-defteri', 'Not Defteri'],
    'org.gnome.eog.desktop': ['fotograf', 'Fotoğraflar'],
    'org.gnome.Totem.desktop': ['film', 'Filmler ve TV'],
    'org.gnome.Evince.desktop': ['pdf'],
    'org.gnome.Cheese.desktop': ['kamera', 'Kamera'],
    'gnome-system-monitor.desktop': ['gorev-yoneticisi', 'Görev Yöneticisi'],
    'gnome-control-center.desktop': ['ayarlar', 'Ayarlar'],
    'snap-store_snap-store.desktop': ['magaza', 'Mağaza'],
    'snap-store_ubuntu-software.desktop': ['magaza', 'Mağaza'],
    'yelp.desktop': ['yardim', 'Yardım'],
};

export const uygAd = app => {
    const ad = UYGULAMALAR[app.get_id()]?.[1];
    return ad ? cev(ad) : app.get_name();
};

// ilk yüklü olanı açar; hiçbiri yoksa sessiz kalmak yerine söyler
export function uygAc(kimlikler, ad, cozum = 'Mağazadan yükleyebilirsin.') {
    const sys = Shell.AppSystem.get_default();
    const app = kimlikler.map(k => sys.lookup_app(k)).find(a => a);
    if (app)
        app.activate();
    else
        Main.notifyError(cev('Bu uygulama yüklü değil: {0}', cev(ad)), cev(cozum));
}

// GNOME 51 sistem izleyicisiz gelebilir: kurucu yükler, başka biri varsa o açılır
export const gorevYoneticisi = () => uygAc(['org.gnome.SystemMonitor.desktop', 'gnome-system-monitor.desktop',
    'net.nokyan.Resources.desktop', 'io.missioncenter.MissionCenter.desktop', 'org.kde.plasma-systemmonitor.desktop'],
'Görev Yöneticisi', 'Kurulum dosyasını yeniden açıp Güncelle dersen yüklenir.');

export function uygSimge(app, size) {
    const own = UYGULAMALAR[app.get_id()]?.[0];
    return own ? new St.Icon({gicon: simge(own), icon_size: size}) : app.create_icon_texture(size);
}

export const uygGicon = app => {
    const own = UYGULAMALAR[app.get_id()]?.[0];
    return own ? simge(own) : app.get_icon();
};

// Uygulama düğmesi sürüklenebilsin: masaüstüne (kısayol) ya da görev çubuğuna (sabitle)
export function suruklenir(b, app) {
    b._delegate = {app, getDragActor: () => uygSimge(app, 48), getDragActorSource: () => b};
    DND.makeDraggable(b, {dragActorOpacity: 200});
}

// kalin / simgeBoy / tepsiBoy / saatBoy 0, saydam / tepsiAra -1: görünümün kendi ölçüsü (core/cubuk.js)
export const CUBUK = {hiza: 'orta', yan: 'alt', kalin: 0, simgeBoy: 0, saydam: -1, bulanik: true, gizle: false,
    arama: 'kutu', gorevDugme: true, panoDugme: true, tarih: true, saniye: false,
    // sağdaki simgeler (core/tepsi.js); listeler yerinde değiştirilmez, hep yenisi yazılır
    // ekCubuk: öbür ekranlarda da çubuk; ekUyg: 'hep' her çubukta bütün pencereler, 'orada' yalnız o ekrandakiler
    ekCubuk: true, ekUyg: 'hep', ayriDugme: false, rozet: true,
    tepsiBoy: 0, tepsiAra: -1, saatBoy: 0, tepsiGizli: [], tepsiHep: [], tepsiYok: []};
// pencereler (core/yasla.js) ve sesler (core/sesler.js)
export const PENCERE = {yaslaYardim: true, buyutKart: true, salla: true, bildirimSesi: true};
const ILK = {...CUBUK, boy: 'orta', simgeler: true, sira: 'ad', tepsi: true, otoDiz: false, kaldirilan: [], havaBirim: 'oto',
    klasorler: [],          // Başlat klasörleri (core/klasor.js)
    ...PENCERE,
    // odak oturumu, sesler, sesle yazma ve altyazının dili ('': görünümün dili), Flatpak uygulamaları
    odakDk: 30, odakBitis: 0, odakBildirim: true, dikteDil: '', altyaziDil: '', flatpak: true, tarayici: false};
export const conf = {...ILK};

// ortak kodda Windows 10 için ayrılan dallar; bu sürümde hep kapalı
export const mod = {on: false};
try {
    Object.assign(conf, JSON.parse(new TextDecoder().decode(GLib.file_get_contents(CONF)[1])));
} catch {}
// elle bozulmuş ya da yarım kalmış dosya: türü tutmayan her ayar varsayılanına döner
for (const [k, ilk] of Object.entries(ILK)) {
    const v = conf[k];
    if (typeof v !== typeof ilk || Array.isArray(v) !== Array.isArray(ilk) || typeof v === 'number' && !Number.isFinite(v))
        conf[k] = Array.isArray(ilk) ? [] : ilk;
}
if (conf.emoji && !Array.isArray(conf.emoji))
    delete conf.emoji;
export function confYaz(part) {
    Object.assign(conf, part);
    GLib.mkdir_with_parents(GLib.path_get_dirname(CONF), 0o755);
    GLib.file_set_contents(CONF, JSON.stringify(conf));
}

export function calistir(argv) {
    try {
        Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
    } catch (e) {
        Main.notifyError(cev('Başlatılamadı'), e.message);
    }
}

// kurulu olan ilk terminal; klasör verilirse orada açılır
export function terminalAc(klasor = null) {
    for (const [ad, ...ek] of [['ptyxis', '--new-window'], ['kgx'], ['gnome-terminal']]) {
        if (GLib.find_program_in_path(ad)) {
            calistir([ad, ...ek, ...klasor ? [`--working-directory=${klasor}`] : []]);
            return;
        }
    }
    Main.notifyError(cev('Başlatılamadı'), cev('Terminal bulunamadı'));
}

// Sağ tık menüsü. items: null = çizgi, {baslik}, {ad, fn, simge?, gicon?, secili?, alt?: [...]}
export class SagTik {
    constructor() {
        this._anchor = new St.Widget({width: 1, height: 1});
        Main.uiGroup.add_child(this._anchor);
        this._mgr = new PopupMenu.PopupMenuManager(Main.panel);
    }

    ac(x, y, items, side = St.Side.TOP) {
        this._menu?.destroy();
        this._anchor.set_position(Math.round(x), Math.round(y));
        const m = this._menu = new PopupMenu.PopupMenu(this._anchor, 0, side);
        m.actor.add_style_class_name('win-menu');
        Main.uiGroup.add_child(m.actor);
        m.actor.hide();
        this._mgr.addMenu(m);
        this._doldur(m, items);
        m.open(BoxPointer.PopupAnimation.FULL);
    }

    get acik() {
        return !!this._menu?.isOpen;
    }

    _doldur(menu, items) {
        for (const it of items) {
            if (!it) {
                menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            } else if (it.baslik) {
                menu.addMenuItem(new PopupMenu.PopupMenuItem(it.baslik, {reactive: false, can_focus: false, style_class: 'win-menu-baslik'}));
            } else if (it.alt) {
                const sub = new PopupMenu.PopupSubMenuMenuItem(it.ad, !!it.simge);
                if (it.simge)
                    sub.icon.icon_name = it.simge;
                menu.addMenuItem(sub);
                this._doldur(sub.menu, it.alt);
            } else {
                const mi = it.simge || it.gicon ? new PopupMenu.PopupImageMenuItem(it.ad, it.simge ?? it.gicon) : new PopupMenu.PopupMenuItem(it.ad);
                if (it.secili !== undefined)
                    mi.setOrnament(it.secili ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
                mi.connect('activate', () => it.fn());
                menu.addMenuItem(mi);
            }
        }
    }

    destroy() {
        this._menu?.destroy();
        this._anchor.destroy();
    }
}
