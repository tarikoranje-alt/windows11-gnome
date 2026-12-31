// Windows 11'in klavye kısayolları. Tuşlar core/schemas içinde, ne yaptıkları burada.
// Başka bir eklentinin ya da kullanıcının kendi kısayoluyla çakışan tuş atlanır: onunki kalır.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Screenshot from 'resource:///org/gnome/shell/ui/screenshot.js';
import * as Keyboard from 'resource:///org/gnome/shell/ui/status/keyboard.js';
import * as Volume from 'resource:///org/gnome/shell/ui/status/volume.js';
import {calistir, gorevYoneticisi, uygAc} from './win-ortak.js';
import {cev, dil} from './dil.js';
import {masaustuEkle, masaustuKapat} from './gorev.js';
import {hdr} from './hdr.js';

const SCHEMA_ID = 'org.gnome.shell.extensions.win11';
const AM = Clutter.AnimationMode;
const SUPER = Clutter.ModifierType.MOD4_MASK;
const GNOME_TUS = ['org.gnome.desktop.wm.keybindings', 'org.gnome.shell.keybindings', 'org.gnome.mutter.keybindings',
    'org.gnome.mutter.wayland.keybindings', 'org.gnome.settings-daemon.plugins.media-keys'];

// Görünüm açıkken GNOME'un değişen kısayolları (asılları pencereler.js saklar, kapanınca geri yazar)
const WM = 'org.gnome.desktop.wm.keybindings', KABUK = 'org.gnome.shell.keybindings';
export const TUS_AYAR = [
    // Super+yukarı / aşağı: köşeye yaslamayı da bilen kendi işlevimiz (win-yukari, win-asagi)
    [WM, 'maximize', 'as', []],
    [WM, 'unmaximize', 'as', ['<Alt>F5']],
    // Super+H sesle yazma; küçültmek Super+aşağı
    [WM, 'minimize', 'as', []],
    [WM, 'maximize-vertically', 'as', ['<Super><Shift>Up']],
    [WM, 'move-to-monitor-up', 'as', []],
    [WM, 'move-to-monitor-down', 'as', []],
    [WM, 'switch-to-workspace-1', 'as', []],
    [KABUK, 'shift-overview-up', 'as', []],
    [KABUK, 'shift-overview-down', 'as', []],
    [KABUK, 'focus-active-notification', 'as', ['<Super><Shift>v']],
    [KABUK, 'screenshot', 'as', ['<Shift>Print', '<Super>Print']],
    [KABUK, 'screenshot-window', 'as', ['<Alt>Print', '<Super><Alt>Print']],
    // rakamlar görev çubuğundaki sırayı izler; GNOME yalnız sabitlenenleri sayar
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(n => [[KABUK, `switch-to-application-${n}`, 'as', []],
        [KABUK, `open-new-window-application-${n}`, 'as', []]]),
    ['org.gnome.settings-daemon.plugins.media-keys', 'logout', 'as', []],
    ['org.gnome.settings-daemon.plugins.media-keys', 'magnifier', 'as', []],
    // yazı kutusundayken Super+noktayı IBus kapıyor
    ['org.freedesktop.ibus.panel.emoji', 'hotkey', 'as', []],
];

const uygAcik = (...k) => () => k.map(i => Shell.AppSystem.get_default().lookup_app(i)).find(a => a)?.activate();
const tersle = (sema, k) => {
    const s = new Gio.Settings({schema_id: sema});
    s.set_boolean(k, !s.get_boolean(k));
};
const ERISIM = 'org.gnome.desktop.a11y.applications';

// '<Primary><super>A' → 'control+super+a'
const duz = a => {
    const m = [...a.matchAll(/<([^>]+)>/g)].map(x => x[1].toLowerCase().replace(/^(primary|ctrl|ctl)$/, 'control').replace(/^(mod4|meta)$/, 'super')
        .replace('mod1', 'alt')).sort();
    return [...m, a.replace(/<[^>]+>/g, '').toLowerCase()].join('+');
};

function oku(kume, s, k) {
    const v = s.get_value(k), t = v.get_type_string();
    for (const a of t === 'as' ? v.deepUnpack() : t === 's' ? [v.deepUnpack()] : [])
        if (/^<\w+>/.test(a))
            kume.add(duz(a));
}

// tuşunu şemasız, doğrudan alan eklentiler
const SEMASIZ = {};

// başkalarının kullandığı tuşlar
function doluTuslar() {
    const dolu = new Set(), src = Gio.SettingsSchemaSource.get_default();
    for (const id of GNOME_TUS) {
        const sema = src.lookup(id, true);
        if (!sema)
            continue;
        const s = new Gio.Settings({settings_schema: sema});
        for (const k of sema.list_keys())
            if (s.get_user_value(k) && !TUS_AYAR.some(a => a[0] === id && a[1] === k))
                oku(dolu, s, k);
    }
    const ozel = 'org.gnome.settings-daemon.plugins.media-keys.custom-keybinding';
    if (src.lookup(ozel, true)) {
        for (const path of new Gio.Settings({schema_id: GNOME_TUS[4]}).get_strv('custom-keybindings'))
            oku(dolu, new Gio.Settings({schema_id: ozel, path}), 'binding');
    }
    const kok = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()];
    for (const uuid of global.settings.get_strv('enabled-extensions')) {
        SEMASIZ[uuid]?.forEach(t => dolu.add(duz(t)));
        const d = kok.map(k => GLib.build_filenamev([k, 'gnome-shell', 'extensions', uuid, 'schemas']))
            .find(y => GLib.file_test(`${y}/gschemas.compiled`, GLib.FileTest.EXISTS));
        if (!d)
            continue;
        try {
            const es = Gio.SettingsSchemaSource.new_from_directory(d, src, false);
            for (const id of es.list_schemas(false)[0]) {
                if (id === SCHEMA_ID)
                    continue;
                const sema = es.lookup(id, false), s = new Gio.Settings({settings_schema: sema});
                sema.list_keys().forEach(k => oku(dolu, s, k));
            }
        } catch (e) {
            console.warn(`Windows11: ${uuid} kısayolları okunamadı: ${e.message}`);
        }
    }
    return dolu;
}

// ------------------------------------------------------------------ yazı ekleme (emoji, pano, tire)
const UCBIRIM = /ptyxis|terminal|kgx|console|konsole|kitty|alacritty|foot|wezterm|ghostty|blackbox|tilix/i;
let klavye = null, acik = false;      // acik: kapandıktan sonra gelen pano yanıtı yeni iş başlatmasın
const bekleyen = new Set();
// pano geçmişi, geri konan yazıyı yeni kopyalanmış saymasın
export const pano = {sessiz: false};

function sonra(ms, fn) {
    if (!acik)
        return;
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
        bekleyen.delete(id);
        fn();
        return GLib.SOURCE_REMOVE;
    });
    bekleyen.add(id);
}

// yazi: metin ya da {tur: mime, veri: bayt dizisi}
function panoyaYaz(yazi, sessiz) {
    const p = St.Clipboard.get_default(), T = St.ClipboardType.CLIPBOARD;
    pano.sessiz = sessiz;
    if (yazi.tur)
        p.set_content(T, yazi.tur, new GLib.Bytes(yazi.veri));
    else
        p.set_text(T, yazi);
    pano.sessiz = false;
}

function yapistirTusu() {
    klavye ??= global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const w = global.display.focus_window, t = [Clutter.KEY_Control_L];
    if (UCBIRIM.test(`${w?.get_wm_class()} ${w?.get_gtk_application_id()}`))
        t.push(Clutter.KEY_Shift_L);
    t.push(Clutter.KEY_v);
    const z = GLib.get_monotonic_time();
    t.forEach((k, i) => klavye.notify_keyval(z + i, k, Clutter.KeyState.PRESSED));
    t.reverse().forEach((k, i) => klavye.notify_keyval(z + 10 + i, k, Clutter.KeyState.RELEASED));
}

// kısayolun tuşları (Super, Shift…) hâlâ basılıysa Ctrl+V başka kısayola dönüşür: bırakılmasını bekle
const BASILI = SUPER | Clutter.ModifierType.SHIFT_MASK | Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.MOD1_MASK;
function yapistir(bitince = null, kalan = 40) {
    if (kalan > 0 && global.get_pointer()[2] & BASILI) {
        sonra(50, () => yapistir(bitince, kalan - 1));
        return;
    }
    yapistirTusu();
    bitince?.();
}

export function panodanYapistir(yazi) {
    panoyaYaz(yazi, false);
    sonra(120, () => yapistir());
}

// panodaki yazıyı bozmadan yapıştır: eskisi az sonra geri konur
function aradanYapistir(yazi) {
    const p = St.Clipboard.get_default();
    p.get_text(St.ClipboardType.CLIPBOARD, (c, eski) => {
        if (!acik)
            return;
        panoyaYaz(yazi, true);
        sonra(60, () => yapistir(() => eski && sonra(700, () => panoyaYaz(eski, true))));
    });
}

// giriş yöntemini bilen uygulamaya doğrudan, ötekilere panodan
export function yazdir(yazi) {
    sonra(120, () => {
        if (Main.inputMethod.currentFocus)
            Main.inputMethod.commit(yazi);
        else
            aradanYapistir(yazi);
    });
}

// ------------------------------------------------------------------ pencere yerleri
const buyuk = w => w.get_maximize_flags ? w.get_maximize_flags() : w.get_maximized();
const kucult = w => w.get_maximize_flags ? w.unmaximize() : w.unmaximize(Meta.MaximizeFlags.BOTH);
const buyut = w => w.get_maximize_flags ? w.maximize() : w.maximize(Meta.MaximizeFlags.BOTH);
const TAM = Meta.MaximizeFlags.BOTH;

// pencere ekranın hangi parçasında: [x, y, en, boy] (0, 0.5, 1) ya da hiçbiri
function bolge(w) {
    const a = Main.layoutManager.getWorkAreaForMonitor(w.get_monitor()), f = w.get_frame_rect();
    const z = [(f.x - a.x) / a.width, (f.y - a.y) / a.height, f.width / a.width, f.height / a.height];
    const y = z.map(v => Math.round(v * 2) / 2);
    return z.every((v, i) => Math.abs(v - y[i]) < 0.04) ? y : null;
}

export class Kisayollar {
    // win: Pencereler; koy(pencere, bölge): placeWindow
    constructor(win, dir, koy) {
        this._win = win;
        this._koy = koy;
        this._adlar = [];
        acik = true;
        this._kur(dir);
        this._buyutec = new Gio.Settings({schema_id: ERISIM});
        this._buyutecId = this._buyutec.connect('changed::screen-magnifier-enabled', () => this._buyutecEsc());
        this._buyutecEsc();
    }

    _kur(dir) {
        let sema;
        try {
            const src = Gio.SettingsSchemaSource.new_from_directory(GLib.build_filenamev([dir, 'schemas']),
                Gio.SettingsSchemaSource.get_default(), false);
            sema = src.lookup(SCHEMA_ID, false);
            const asil = new Gio.Settings({settings_schema: sema});
            // çakışanlar ayıklanmış kopya yalnız bellekte: kullanıcının ayarına yazılmaz
            this._ayar = Gio.Settings.new_full(sema, Gio.memory_settings_backend_new(), null);
            const dolu = doluTuslar();
            this.atlanan = [];
            for (const k of sema.list_keys()) {
                const t = asil.get_strv(k);
                this.atlanan.push(...t.filter(a => dolu.has(duz(a))));
                this._ayar.set_strv(k, t.filter(a => !dolu.has(duz(a))));
            }
        } catch (e) {
            logError(e, 'Windows11: kısayol şeması');
            return;
        }
        const mode = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;
        const isler = this._isler();
        for (const [ad, fn] of Object.entries(isler)) {
            if (!sema.has_key(ad) || !this._ayar.get_strv(ad).length)
                continue;
            Main.wm.addKeybinding(ad, this._ayar, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT, mode,
                (...a) => fn(a.find(x => x?.get_key_code)));
            this._adlar.push(ad);
        }
    }

    _isler() {
        const w = this._win, kutu = w.kutu;
        const kayit = () => Screenshot.showScreenRecordingUI();
        const is = {
            // --- çubuk ve paneller
            'win-ara': () => w.start.toggle(),
            'win-baslat': () => w.start.toggle(),
            'win-menu': () => w._gucMenu(),
            'win-odak': () => this._cubukOdak(1),
            'win-odak-geri': () => this._cubukOdak(-1),
            'win-tepsi': () => this._odakla(w._ok.visible ? w._ok : Main.panel.statusArea.quickSettings),
            'win-cubuk-ayar': () => w.ayar.open(),
            'win-takvim': () => {
                w.cubuk.goster();
                Main.panel.statusArea.dateMenu.menu.toggle();
            },
            'win-ses': () => this._sesCikisi(),
            'win-rakam': ev => this._tus(ev),
            'win-simge': ev => this._tus(ev),
            'win-rakam-yeni': ev => this._tus(ev, 'yeni'),
            'win-tire': ev => this._tus(ev, 'yeni'),
            'win-rakam-son': ev => this._tus(ev, 'son'),
            'win-rakam-menu': ev => this._tus(ev, 'menu'),
            // --- pencereler ve masaüstleri
            'win-yerlesim': () => w.snap.show(),
            'win-masaustu': () => w._showDesktop(),
            'win-kucult': () => this._hepsi(true),
            'win-geri-ac': () => this._hepsi(false),
            'win-yalniz': () => this._yalniz(),
            'win-yukari': () => this._dikeyTasi(-1),
            'win-asagi': () => this._dikeyTasi(1),
            'win-ust-yari': () => this._yarim(0),
            'win-alt-yari': () => this._yarim(0.5),
            'win-onar': () => {
                const p = this._pencere();
                if (p && buyuk(p))
                    kucult(p);
            },
            'win-tam-ekran': () => {
                const p = this._pencere();
                if (p)
                    p.is_fullscreen() ? p.unmake_fullscreen() : p.make_fullscreen();
            },
            'win-gorev': () => Main.overview.toggle(),
            'win-yeni-masa': () => masaustuEkle().activate(global.get_current_time()),
            'win-kapat-masa': () => masaustuKapat(global.workspace_manager.get_active_workspace()),
            // --- uygulamalar ve ayarlar
            'win-dosyalar': () => Shell.AppSystem.get_default().lookup_app('org.gnome.Nautilus.desktop')?.open_new_window(-1),
            'win-gorevler': () => gorevYoneticisi(),
            'win-ayarlar': uygAcik('org.gnome.Settings.desktop'),
            'win-erisim': uygAcik('gnome-universal-access-panel.desktop'),
            'win-yansit': uygAcik('org.gnome.NetworkDisplays.desktop', 'gnome-display-panel.desktop'),
            'win-hakkinda': () => calistir(['gnome-control-center', 'system', 'about']),
            'win-ag': () => calistir(['nautilus', '--new-window', 'network:///']),
            'win-yardim': () => uygAc(['org.gnome.Connections.desktop', 'org.remmina.Remmina.desktop'], 'Uzak Masaüstü'),
            'win-kayit': kayit,
            // --- kendi pencerelerimiz
            'win-calistir': () => kutu.calistir.open(),
            'win-gecmis': () => kutu.gecmis.open(),
            'win-guvenlik': () => kutu.guvenlik.open(),
            // --- erişilebilirlik, ekran, ses
            'win-ekran-okuyucu': () => tersle(ERISIM, 'screen-reader-enabled'),
            'win-ekran-klavye': () => tersle(ERISIM, 'screen-keyboard-enabled'),
            'win-renk': () => this._renk(),
            'win-uyandir': () => this._uyandir(),
            'win-mikrofon': () => this._mikrofon(),
            'win-hdr': () => hdr(),
            'win-dikte': () => w.sesler.dikte.toggle(),
            'win-altyazi': () => w.sesler.altyazi.toggle(),
            'win-giris': () => Keyboard.getInputSourceManager()._mruSources[1]?.activate(true),
        };
        if (w.pano)
            is['win-pano'] = () => w.pano.toggle();
        // Super+Z başkasındaysa yedeği
        if (!this._ayar.get_strv('win-yerlesim').length)
            is['win-yerlesim-yedek'] = is['win-yerlesim'];
        // Windows'ta Geri Bildirim Merkezi: ayrı sürümde sorun bildirme sayfası
        if (dil.degisti)
            is['win-bildir'] = () => Gio.AppInfo.launch_default_for_uri('https://github.com/tarikoranje-alt/windows11-gnome/issues', null);
        return is;
    }

    // Rakam ve noktalama tuşları klavye düzenine göre üst üste gelebilir (Türkçe Q'da + ile 4, ; ile virgül aynı tuş).
    // Hangisine basıldığını tuşun kendisi söyler: rakam sırası hep görev çubuğudur.
    _tus(ev, tur = '') {
        const kod = ev?.get_key_code() ?? 0;
        if (kod >= 10 && kod <= 19) {
            this._uygulama(kod - 10, tur);
            return;
        }
        const k = ev?.get_key_symbol();
        if (tur) {
            if (tur === 'yeni' && [Clutter.KEY_minus, Clutter.KEY_underscore].includes(k))
                yazdir('—');
        } else if (k === Clutter.KEY_comma) {
            this._goz();
        } else if (k === Clutter.KEY_period || k === Clutter.KEY_semicolon) {
            this._win.kutu.emoji.open();
        } else if (k === Clutter.KEY_minus || k === Clutter.KEY_KP_Subtract) {
            this._yakin(-1);
        } else if ([Clutter.KEY_plus, Clutter.KEY_equal, Clutter.KEY_asterisk, Clutter.KEY_KP_Add].includes(k)) {
            this._yakin(1);
        }
    }

    _dugmeler() {
        return this._win.dug.sirali();
    }

    _uygulama(i, tur) {
        // birleştirme kapalıyken bir uygulamanın birkaç düğmesi olur: sayı uygulamayı gösterir
        const b = this._dugmeler().filter((x, n, l) => l.findIndex(y => y.app === x.app) === n)[i];
        if (!b)
            return;
        const app = b.app, p = b.pencereler(true);
        this._win.cubuk.goster();
        if (tur === 'menu') {
            this._win.uygMenu(app, b.actor);
        } else if (tur === 'yeni' || !p.length) {
            b.bounce();
            p.length && app.can_open_new_window() ? app.open_new_window(-1) : app.activate();
        } else if (tur === 'son') {
            Main.activateWindow(p[0]);
        } else if (p.length === 1) {
            p[0].has_focus() ? p[0].minimize() : Main.activateWindow(p[0]);
        } else {
            // birden çok pencere: her basışta sıradaki
            const s = [...p].sort((x, y) => x.get_stable_sequence() - y.get_stable_sequence());
            const n = s.findIndex(x => x.has_focus());
            Main.activateWindow(n < 0 ? p[0] : s[(n + 1) % s.length]);
        }
    }

    // --- klavyeyle görev çubuğu: oklarla gezilir, Enter açar, Esc çıkar
    _odakla(a) {
        this._win.cubuk.goster();
        a?.grab_key_focus();
    }

    _cubukOdak(yon) {
        const d = this._dugmeler().map(b => b.actor);
        const i = d.indexOf(global.stage.key_focus);
        this._odakla(i < 0 ? d.at(yon > 0 ? 0 : -1) : d[(i + yon + d.length) % d.length]);
    }

    // --- pencereler
    _pencere() {
        const w = global.display.focus_window;
        return w?.get_window_type() === Meta.WindowType.NORMAL ? w : null;
    }

    _pencereler() {
        return global.workspace_manager.get_active_workspace().list_windows()
            .filter(w => w.get_window_type() === Meta.WindowType.NORMAL && !w.skip_taskbar);
    }

    _hepsi(kucuk) {
        if (kucuk) {
            const a = this._pencereler().filter(w => !w.minimized);
            if (a.length)
                this._win._hidden = a;
            a.forEach(w => w.minimize());
        } else {
            const once = global.display.focus_window;
            this._pencereler().filter(w => w.minimized).forEach(w => w.unminimize());
            if (once)
                Main.activateWindow(once);
        }
    }

    _yalniz() {
        const p = this._pencere(), d = this._pencereler().filter(w => w !== p);
        const acik = d.filter(w => !w.minimized);
        if (acik.length) {
            this._gizlenen = acik;
            acik.forEach(w => w.minimize());
        } else {
            this._gizlenen?.filter(w => d.includes(w)).forEach(w => w.unminimize());
            this._gizlenen = null;
        }
        if (p)
            Main.activateWindow(p);
    }

    _yarim(y) {
        const p = this._pencere();
        if (p?.allows_resize())
            this._koy(p, [0, y, 1, 0.5]);
    }

    // büyük ↔ normal ↔ küçültülmüş; yana yaslanmışsa köşelere
    _dikeyTasi(yon) {
        const p = this._pencere();
        if (!p)
            return;
        if (buyuk(p) === TAM) {
            if (yon > 0)
                kucult(p);
            return;
        }
        const z = p.allows_resize() ? bolge(p) : null;
        if (z && z[2] === 0.5 && z[3] === 1) {
            this._koy(p, [z[0], yon > 0 ? 0.5 : 0, 0.5, 0.5]);
        } else if (z && z[2] === 0.5 && z[3] === 0.5 && (z[1] === 0) === (yon > 0)) {
            this._koy(p, [z[0], 0, 0.5, 1]);
        } else if (yon > 0) {
            p.can_minimize() && p.minimize();
        } else if (p.can_maximize()) {
            buyut(p);
        }
    }

    // Super+virgül: Super basılı kaldıkça pencereler saydam
    _goz() {
        if (this._gozId)
            return;
        this._saydam = global.get_window_actors().filter(a => a.visible && a.meta_window.get_window_type() !== Meta.WindowType.DESKTOP);
        this._saydam.forEach(a => a.ease({opacity: 0, duration: 150, mode: AM.EASE_OUT_QUAD}));
        this._gozId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => {
            if (global.get_pointer()[2] & SUPER)
                return GLib.SOURCE_CONTINUE;
            this._gozId = 0;
            this._gozBit(150);
            return GLib.SOURCE_REMOVE;
        });
    }

    _gozBit(duration) {
        const acik = global.get_window_actors();
        for (const a of this._saydam ?? [])
            if (acik.includes(a))
                a.ease({opacity: 255, duration, mode: AM.EASE_OUT_QUAD});
        this._saydam = null;
    }

    // --- büyüteç
    _yakin(yon) {
        const b = new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.magnifier'});
        const acik = this._buyutec.get_boolean('screen-magnifier-enabled'), k = b.get_double('mag-factor');
        if (!acik && yon < 0) {
            yazdir('–');
        } else if (!acik) {
            b.set_double('mag-factor', 2);
            this._buyutec.set_boolean('screen-magnifier-enabled', true);
        } else if (k + yon <= 1) {
            this._buyutec.set_boolean('screen-magnifier-enabled', false);
        } else {
            b.set_double('mag-factor', Math.min(16, k + yon));
        }
    }

    // Super+Esc GNOME'da başka işe yarar (klavyeyi tutan uygulamadan kurtulma): yalnız büyüteç açıkken bizim
    _buyutecEsc() {
        const on = !this._bitti && this._buyutec.get_boolean('screen-magnifier-enabled');
        if (on === !!this._esc)
            return;
        this._esc = on;
        Meta.keybindings_set_custom_handler('restore-shortcuts',
            on ? () => this._buyutec.set_boolean('screen-magnifier-enabled', false) : null);
    }

    _renk() {
        if (Main.uiGroup.get_effect('win11-win-gri'))
            Main.uiGroup.remove_effect_by_name('win11-win-gri');
        else
            Main.uiGroup.add_effect_with_name('win11-win-gri', new Clutter.DesaturateEffect({factor: 1}));
    }

    _uyandir() {
        Gio.DBus.session.call('org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig', 'org.freedesktop.DBus.Properties', 'Set',
            new GLib.Variant('(ssv)', ['org.gnome.Mutter.DisplayConfig', 'PowerSaveMode', new GLib.Variant('i', 0)]),
            null, Gio.DBusCallFlags.NONE, -1, null, null);
        const k = new St.Widget({style: 'background-color: black;', width: global.stage.width, height: global.stage.height});
        Main.uiGroup.add_child(k);
        k.ease({opacity: 0, delay: 120, duration: 200, onStopped: () => k.destroy()});
    }

    // --- ses
    _mikrofon() {
        const k = Volume.getMixerControl().get_default_source();
        if (!k)
            return;
        const kapali = !k.is_muted;
        k.change_is_muted(kapali);
        const o = Main.osdWindowManager, ic = new Gio.ThemedIcon({name: kapali ? 'microphone-sensitivity-muted-symbolic' : 'microphone-sensitivity-high-symbolic'});
        const ad = kapali ? cev('Mikrofon kapalı') : cev('Mikrofon açık');
        o.showAll ? o.showAll(ic, ad, null, null) : o.show(-1, ic, ad, null, null);
    }

    _sesCikisi() {
        this._win.cubuk.goster();
        const qs = Main.panel.statusArea.quickSettings;
        qs.menu.open();
        const o = qs._volumeOutput?.quickSettingsItems[0];
        // panel açılıp yerleşmeden sayfa açılırsa ölçüsü hesaplanamıyor
        this._sesId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 260, () => {
            this._sesId = 0;
            if (o?.menuEnabled && qs.menu.isOpen)
                o.menu.open(true);
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this._bitti = true;
        acik = false;
        for (const ad of this._adlar)
            Main.wm.removeKeybinding(ad);
        this._buyutec.disconnect(this._buyutecId);
        this._buyutecEsc();
        if (this._gozId)
            GLib.source_remove(this._gozId);
        this._gozId = 0;
        if (this._sesId)
            GLib.source_remove(this._sesId);
        this._sesId = 0;
        this._gozBit(0);
        Main.uiGroup.remove_effect_by_name('win11-win-gri');
        bekleyen.forEach(id => GLib.source_remove(id));
        bekleyen.clear();
        klavye = null;
    }
}
