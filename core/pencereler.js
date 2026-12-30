// Windows 11 düzeni: core.js kurar, eklenti kapanınca söker.
//
//  - Üst çubuk ekranın altına iner: ortada (ya da solda) Başlat + arama + Görev
//    Görünümü + uygulamalar, sağda sistem simgeleri, iki satırlı saat/tarih ve en
//    sağda "masaüstünü göster" şeridi. Düğmelerin üstünde canlı pencere önizlemesi.
//  - Masaüstü simgeleri masaustu.js'te, Hızlı Ayarlar/takvim paneller.js'te.
//  - Başlat menüsü (Super tuşu da açar): arama, sabitlenmişler, önerilen son
//    dosyalar, tüm uygulamalar, kullanıcı ve güç düğmesi.
//  - Kısayollar kisayol.js'te, onların açtığı küçük pencereler kutular.js'te.
//  - Uygulamalarda simge durumuna küçült / büyüt / kapat düğmeleri (Windows sırası).
//
// Kalıcı ayar değişikliklerinin asılları ~/.cache/win11/pencereler.json'da
// tutulur; eklenti kapanınca geri yazılır (hâlâ bizim
// koyduğumuz değerdeyseler). Kabuk çökse bile dosya sayesinde geri alınabilir.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';
import St from 'gi://St';
import GnomeDesktop from 'gi://GnomeDesktop';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import {gorevYoneticisi, uygAc, suruklenir, SagTik, simge, simgeYolu, uygAd, uygSimge, conf, confYaz, terminalAc, mod} from './win-ortak.js';
import {cev, dil, dilSec, DILLER, kisaTarih, saatYaz} from './dil.js';
import {Masaustu} from './masaustu.js';
import {Uygulamalar, uygCss, uygTemizle} from './uygulamalar.js';
import {Paneller} from './paneller.js';
import {Gorev, masaustuEkle, masaustuKapat} from './gorev.js';
import {panoSinifi, PanoDugme} from './pano.js';
import {Cubuk, basta, bosAlan, cubukta, dikey, kalinlik, kayma, menuNokta, menuYani, simgeBoy, yaninda} from './cubuk.js';
import {ayarSinifi} from './cubuk-ayar.js';
import {Kisayollar, TUS_AYAR} from './kisayol.js';
import {kutular} from './kutular.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import {ensureActorVisibleInScrollView} from 'resource:///org/gnome/shell/misc/animationUtils.js';
import {PACKAGE_VERSION} from 'resource:///org/gnome/shell/misc/config.js';

const AM = Clutter.AnimationMode;
const SHIFT = Clutter.ModifierType.SHIFT_MASK, CTRL = Clutter.ModifierType.CONTROL_MASK;
const CACHE = GLib.build_filenamev([GLib.get_user_cache_dir(), 'win11']);
const ORIG_FILE = GLib.build_filenamev([CACHE, 'pencereler.json']);
const GTK_BEGIN = '/* WINDOWS11-GNOME BAŞLANGIÇ: eklenti kapanınca kendiliğinden silinir */';
const GTK_END = '/* WINDOWS11-GNOME BİTİŞ */';
const GNOME = parseInt(PACKAGE_VERSION);

// Kalıcı ayarlar: [şema, anahtar, tür, bizim değerimiz]
const AYARLAR = [
    ['org.gnome.desktop.wm.preferences', 'button-layout', 's', 'appmenu:minimize,maximize,close'],
    ['org.gnome.desktop.interface', 'enable-hot-corners', 'b', false],
    ['org.gnome.desktop.interface', 'font-name', 's', 'Selawik 11'],
    ['org.gnome.desktop.wm.preferences', 'titlebar-font', 's', 'Selawik 11'],
    ['org.gnome.desktop.wm.keybindings', 'switch-windows', 'as', ['<Alt>Tab']],
    ['org.gnome.desktop.wm.keybindings', 'switch-windows-backward', 'as', ['<Shift><Alt>Tab']],
    // Super+Tab Görev Görünümü'nü açar (win-gorev)
    ['org.gnome.desktop.wm.keybindings', 'switch-applications', 'as', []],
    ['org.gnome.desktop.wm.keybindings', 'switch-applications-backward', 'as', []],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-left', 'as', ['<Super><Control>Left', '<Super>Page_Up', '<Control><Alt>Left']],
    ['org.gnome.desktop.wm.keybindings', 'switch-to-workspace-right', 'as', ['<Super><Control>Right', '<Super>Page_Down', '<Control><Alt>Right']],
    // Windows harfleri: A Hızlı Ayarlar, N bildirimler, S/Q arama (win-ara), Shift+S ekran alıntısı
    ['org.gnome.shell.keybindings', 'toggle-quick-settings', 'as', ['<Super>a']],
    ['org.gnome.shell.keybindings', 'toggle-application-view', 'as', []],
    ['org.gnome.shell.keybindings', 'toggle-message-tray', 'as', ['<Super>n']],
    ['org.gnome.shell.keybindings', 'show-screenshot-ui', 'as', ['Print', '<Super><Shift>s']],
    ['org.gnome.desktop.interface', 'icon-theme', 's', 'Windows11-GNOME'],
    ['org.gnome.desktop.interface', 'cursor-theme', 's', 'Windows11-GNOME'],
    // masaüstleri elle eklenip kapatılır; sayısı masaustuSayisi() ile taşınır
    ['org.gnome.mutter', 'dynamic-workspaces', 'b', false],
    ...TUS_AYAR,
].filter(([s, k]) => Gio.SettingsSchemaSource.get_default().lookup(s, true)?.has_key(k));

// başlık düğmelerinin ince çizgili simgeleri (yazı rengine boyanır)
const glif = ad => `-gtk-recolor(url("${GLib.filename_to_uri(simgeYolu(ad).replace(/\.svg$/, '-symbolic.svg'), null)}"))`;

const gtk4Css = () => `
/* Windows 11 renkleri, 8px köşe, sağ üst köşeye yapışık geniş başlık düğmeleri */
:root {
  --window-radius: 8px;
  --accent-bg-color: #005fb8; --accent-fg-color: #ffffff; --accent-color: #005fb8;
  --window-bg-color: #f3f3f3; --view-bg-color: #ffffff; --headerbar-bg-color: #f3f3f3;
  --headerbar-backdrop-color: #f3f3f3; --sidebar-bg-color: #eeeeee; --sidebar-backdrop-color: #eeeeee;
  --card-bg-color: #fbfbfb; --popover-bg-color: #f9f9f9; --dialog-bg-color: #f3f3f3;
}
@media (prefers-color-scheme: dark) {
  :root {
    --accent-bg-color: #4cc2ff; --accent-fg-color: #000000; --accent-color: #4cc2ff;
    --window-bg-color: #202020; --view-bg-color: #272727; --headerbar-bg-color: #202020;
    --headerbar-backdrop-color: #202020; --sidebar-bg-color: #1c1c1c; --sidebar-backdrop-color: #1c1c1c;
    --card-bg-color: #2b2b2b; --popover-bg-color: #2c2c2c; --dialog-bg-color: #202020;
  }
}
button:not(.circular):not(.pill), entry, spinbutton { border-radius: 4px; }
popover > contents { border-radius: 8px; }
windowcontrols.end { margin: -6px -7px -6px 0; border-spacing: 0; }
windowcontrols > button {
  min-width: 46px; min-height: 32px; margin: 0; padding: 0;
  border-radius: 0; background: none; box-shadow: none;
}
windowcontrols > button > image {
  background: none; box-shadow: none; padding: 0; border-radius: 0; opacity: 0;
}
windowcontrols > button.minimize, windowcontrols > button.maximize, windowcontrols > button.close {
  background-repeat: no-repeat; background-position: center; background-size: 16px 16px;
}
windowcontrols > button.minimize { background-image: ${glif('win-kucult')}; }
windowcontrols > button.maximize { background-image: ${glif('win-buyut')}; }
window.maximized windowcontrols > button.maximize { background-image: ${glif('win-onar')}; }
windowcontrols > button.close { background-image: ${glif('win-kapat')}; }
windowcontrols > button:hover, windowcontrols > button:hover > image { background-color: transparent; }
windowcontrols > button:hover { background-color: alpha(currentColor, 0.08); }
windowcontrols > button:active { background-color: alpha(currentColor, 0.05); }
windowcontrols > button.close:hover { background-color: #c42b1c; color: #ffffff; }
windowcontrols > button.close:active { background-color: #c84031; color: #ffffff; }
`;
const gtk3Css = () => `
decoration, window.csd, headerbar, .titlebar { border-top-left-radius: 8px; border-top-right-radius: 8px; }
headerbar button.titlebutton, .titlebar button.titlebutton {
  min-width: 44px; min-height: 30px; margin: 0; padding: 0; border-radius: 0; background: none; box-shadow: none; border: none;
}
button.titlebutton.minimize { background-repeat: no-repeat; background-position: center; background-size: 16px 16px; background-image: ${glif('win-kucult')}; }
button.titlebutton.maximize { background-repeat: no-repeat; background-position: center; background-size: 16px 16px; background-image: ${glif('win-buyut')}; }
window.maximized button.titlebutton.maximize { background-repeat: no-repeat; background-position: center; background-size: 16px 16px; background-image: ${glif('win-onar')}; }
button.titlebutton.close { background-repeat: no-repeat; background-position: center; background-size: 16px 16px; background-image: ${glif('win-kapat')}; }
headerbar button.titlebutton > image, .titlebar button.titlebutton > image { opacity: 0; }
headerbar button.titlebutton:hover, .titlebar button.titlebutton:hover { background-color: alpha(currentColor, 0.08); }
headerbar button.titlebutton.close:hover, .titlebar button.titlebutton.close:hover {
  background-color: #c42b1c; color: #ffffff;
}
`;

// GNOME 48'in GTK'sı @media tanımıyor: koyu renkler o anki duruma göre açık yazılır (değişince setDark yeniler)
function medya(css) {
    if (GNOME >= 49)
        return css;
    const koyu = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('color-scheme') === 'prefer-dark';
    return css.replace(/^@media \(prefers-color-scheme: dark\) \{\n([\s\S]*?)^\}\n/gm, (m, ic) => koyu ? ic : '');
}

// Windows 10: köşesiz, daha düz renkler
function surumCss(css) {
    if (!mod.on)
        return css;
    const renk = {'#f3f3f3': '#ffffff', '#eeeeee': '#f2f2f2', '#fbfbfb': '#f7f7f7', '#f9f9f9': '#f2f2f2', '#005fb8': '#0078d7',
        '#4cc2ff': '#0078d7', '#000000': '#ffffff', '#1c1c1c': '#171717', '#272727': '#191919', '#c42b1c': '#e81123', '#c84031': '#f1707a'};
    return css.replace(/(radius: )([\d px]+)/g, (m, a, r) => Math.max(...r.match(/\d+/g)) > 8 ? m : `${a}0px`)
        .replace(/#[0-9a-f]{6}/g, c => renk[c] ?? c).replace('Windows 11 renkleri, 8px köşe', 'Windows 10 renkleri, köşesiz');
}

function readJson(path) {
    try {
        const [, bytes] = GLib.file_get_contents(path);
        return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return null;
    }
}

function readText(path) {
    try {
        const [, bytes] = GLib.file_get_contents(path);
        return new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
}

function sameValue(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

function getValue(settings, key, type) {
    if (type === 's')
        return settings.get_string(key);
    if (type === 'b')
        return settings.get_boolean(key);
    return settings.get_strv(key);
}

function setValue(settings, key, type, v) {
    if (type === 's')
        settings.set_string(key, v);
    else if (type === 'b')
        settings.set_boolean(key, v);
    else
        settings.set_strv(key, v);
}

function gtkFiles() {
    const cfg = GLib.get_user_config_dir();
    return [[GLib.build_filenamev([cfg, 'gtk-4.0', 'gtk.css']), surumCss(medya(gtk4Css() + uygCss()))],
        [GLib.build_filenamev([cfg, 'gtk-3.0', 'gtk.css']), surumCss(gtk3Css())]];
}

function stripBlock(text) {
    const a = text.indexOf(GTK_BEGIN);
    const b = text.indexOf(GTK_END);
    if (a < 0 || b < a)
        return text;
    return (text.slice(0, a) + text.slice(b + GTK_END.length)).replace(/\n{3,}/g, '\n\n');
}

// asıl ayarları kaydet (zaten kayıt varsa — çökme / sürüm yenileme — dokunma) ve bizimkileri yaz
function applySettings() {
    if (!GLib.file_test(ORIG_FILE, GLib.FileTest.EXISTS)) {
        // (sondaki bizim değer kaldir.sh için: eklenti çalışmazken de geri alabilsin)
        const orig = {ayarlar: AYARLAR.map(([schema, key, type, bizim]) =>
            [schema, key, type, getValue(new Gio.Settings({schema_id: schema}), key, type), bizim])};
        GLib.mkdir_with_parents(CACHE, 0o755);
        GLib.file_set_contents(ORIG_FILE, JSON.stringify(orig));
    } else {
        // önceki sürümden kalan kayıt: yeni eklenen ayarların aslını da ekle
        const orig = readJson(ORIG_FILE) ?? {ayarlar: []};
        for (const [schema, key, type, bizim] of AYARLAR) {
            const eski = orig.ayarlar.find(a => a[0] === schema && a[1] === key);
            if (eski)
                eski[4] = bizim;
            else
                orig.ayarlar.push([schema, key, type, getValue(new Gio.Settings({schema_id: schema}), key, type), bizim]);
        }
        GLib.file_set_contents(ORIG_FILE, JSON.stringify(orig));
    }
    // Sabit masaüstüne geçerken şu an kullanılanlar kalsın, boş 4 masaüstü açılmasın
    const mut = new Gio.Settings({schema_id: 'org.gnome.mutter'});
    if (mut.get_boolean('dynamic-workspaces')) {
        const wp = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'});
        const orig = readJson(ORIG_FILE) ?? {ayarlar: []};
        orig.masaustu ??= wp.get_int('num-workspaces');
        GLib.file_set_contents(ORIG_FILE, JSON.stringify(orig));
        const m = global.workspace_manager;
        let son = 0;
        for (let i = 0; i < m.n_workspaces; i++) {
            const w = m.get_workspace_by_index(i);
            if (w.active || w.list_windows().some(o => !o.is_on_all_workspaces()))
                son = i;
        }
        wp.set_int('num-workspaces', son + 1);
    }
    for (const [schema, key, type, ours] of AYARLAR) {
        const s = new Gio.Settings({schema_id: schema});
        if (!sameValue(getValue(s, key, type), ours))
            setValue(s, key, type, ours);
    }
    gtkYaz();
}

function gtkYaz() {
    for (const [path, css] of gtkFiles()) {
        GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
        const old = stripBlock(readText(path) ?? '');
        GLib.file_set_contents(path, `${old.trimEnd()}\n${GTK_BEGIN}${css}${GTK_END}\n`.replace(/^\n/, ''));
    }
}

// geri al: yalnızca hâlâ bizim değerimizde olan ayarlar asıllarına döner
export function temizle() {
    uygTemizle();
    const orig = readJson(ORIG_FILE);
    if (orig) {
        for (const [schema, key, type, value] of orig.ayarlar ?? []) {
            const ours = AYARLAR.find(a => a[0] === schema && a[1] === key)?.[3];
            const s = new Gio.Settings({schema_id: schema});
            if (sameValue(getValue(s, key, type), ours))
                setValue(s, key, type, value);
        }
        if (orig.masaustu)
            new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'}).set_int('num-workspaces', orig.masaustu);
    }
    for (const [path] of gtkFiles()) {
        const text = readText(path);
        if (text === null || !text.includes(GTK_BEGIN))
            continue;
        const rest = stripBlock(text);
        if (rest.trim() === '')
            Gio.File.new_for_path(path).delete(null);
        else
            GLib.file_set_contents(path, rest);
    }
    try {
        Gio.File.new_for_path(ORIG_FILE).delete(null);
    } catch {}
}

function icon(name, size, style = null) {
    return new St.Icon({icon_name: name, icon_size: size, style_class: style});
}

function relTime(us) {
    const s = (GLib.get_real_time() - us) / 1e6;
    if (s < 90)
        return cev('Az önce');
    if (s < 3600)
        return cev('{0} dk önce', Math.round(s / 60));
    if (s < 86400)
        return cev('{0} sa önce', Math.round(s / 3600));
    if (s < 172800)
        return cev('Dün');
    if (s < 7 * 86400)
        return cev('{0} gün önce', Math.round(s / 86400));
    return kisaTarih(new Date(us / 1000));
}

// ~/.local/share/recently-used.xbel → en yeni, hâlâ var olan dosyalar
function recentFiles(limit) {
    const text = readText(GLib.build_filenamev([GLib.get_user_data_dir(), 'recently-used.xbel'])) ?? '';
    const out = [];
    for (const m of text.matchAll(/<bookmark\s+href="([^"]+)"[^>]*?modified="([^"]+)"/g)) {
        const t = GLib.DateTime.new_from_iso8601(m[2], null);
        out.push({uri: m[1].replace(/&amp;/g, '&'), time: t ? t.to_unix() * 1e6 : 0});
    }
    out.sort((a, b) => b.time - a.time);
    const res = [];
    const seen = new Set();
    for (const r of out) {
        if (res.length >= limit)
            break;
        if (seen.has(r.uri) || !r.uri.startsWith('file://'))
            continue;
        seen.add(r.uri);
        const file = Gio.File.new_for_uri(r.uri);
        if (!file.query_exists(null))
            continue;
        const [type] = Gio.content_type_guess(file.get_basename(), null);
        res.push({...r, file, name: file.get_basename(), gicon: Gio.content_type_get_icon(type)});
    }
    return res;
}

function launchUri(uri) {
    try {
        Gio.AppInfo.launch_default_for_uri(uri, global.create_app_launch_context(0, -1));
    } catch (e) {
        logError(e, 'Windows11');
    }
}

function lookupApp(...ids) {
    const sys = Shell.AppSystem.get_default();
    for (const id of ids) {
        const app = sys.lookup_app(id);
        if (app)
            return app;
    }
    return null;
}

// ------------------------------------------------------------------ Modal açılır pencere tabanı
// Tüm ekranı kaplayan saydam kök + içinde kutu; dışarı tıklayınca ya da Esc ile kapanır.
// Super basılırken menüyü kapattı: aynı tuşun bırakılışı (overlay-key) Başlat'ı yeniden açmasın
let superKapatti = 0;

class Modal {
    constructor(styleClass) {
        this.root = new St.Widget({reactive: true, visible: false, name: 'win11WinModal'});
        this.box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, reactive: true, style_class: styleClass});
        this.cam = new St.Widget();
        this.root.add_child(this.cam);
        this.root.add_child(this.box);
        for (const [c, o] of [['X', 3], ['Y', 3], ['WIDTH', -6], ['HEIGHT', -6]])
            this.cam.add_constraint(new Clutter.BindConstraint({source: this.box, coordinate: Clutter.BindCoordinate[c], offset: o}));
        for (const p of ['opacity', 'translation-x', 'translation-y'])
            this.box.bind_property(p, this.cam, p, GObject.BindingFlags.SYNC_CREATE);
        // Kutunun içindeki basışı yutma: yutulursa St.Button'ların tıklama hareketi iptal olur
        this.root.connect('button-press-event', (a, ev) => {
            const [x, y] = ev.get_coords();
            const alt = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
            if (alt && alt !== this.root && this.root.contains(alt))
                return Clutter.EVENT_PROPAGATE;
            // Basış bitmeden kapatma: GNOME 51 aynı basışı alttaki düğmeye de verip sürükleme başlatıyor
            const dugme = ev.get_button();
            this._kapatId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                this._kapatId = 0;
                if (this.isOpen) {
                    this.close();
                    this._disari?.(x, y, dugme);
                }
                return GLib.SOURCE_REMOVE;
            });
            return Clutter.EVENT_STOP;
        });
        this.root.connect('key-press-event', (a, ev) => this._key(ev));
        // Super yakalama aşamasında: yazı kutusu odaktayken giriş yöntemi (IBus) onu yutuyor
        this.root.connect('captured-event', (a, ev) => {
            if (ev.type() !== Clutter.EventType.KEY_PRESS ||
                ![Clutter.KEY_Super_L, Clutter.KEY_Super_R].includes(ev.get_key_symbol()))
                return Clutter.EVENT_PROPAGATE;
            // Super+W gibi bir kısayolla açılınca hâlâ basılı olan Super buraya yeniden bildirilir
            if (GLib.get_monotonic_time() - this._acilis > 150000) {
                superKapatti = GLib.get_monotonic_time();
                this.close();
            }
            return Clutter.EVENT_STOP;
        });
        Main.layoutManager.addTopChrome(this.root);
        this.isOpen = false;
    }

    _key(ev) {
        if (ev.get_key_symbol() === Clutter.KEY_Escape) {
            this.close();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _monitor() {
        return Main.layoutManager.primaryMonitor;
    }

    open() {
        if (this.isOpen)
            return false;
        const m = this._monitor();
        this.root.set_position(m.x, m.y);
        this.root.set_size(m.width, m.height);
        this.root.reactive = true;
        this.root.show();
        this._grab = Main.pushModal(this.root, {actionMode: Shell.ActionMode.POPUP});
        this.isOpen = true;
        this._acilis = GLib.get_monotonic_time();
        return true;
    }

    close() {
        if (!this.isOpen)
            return;
        this.isOpen = false;
        this.root.reactive = false;     // kapanma animasyonu sırasında tıklamaları tutmasın
        if (this._grab)
            Main.popModal(this._grab);
        this._grab = null;
        this.box.remove_all_transitions();
        this.box.ease({
            opacity: 0, ...this._kapanis?.() ?? {translation_y: 24}, duration: 140, mode: AM.EASE_IN_QUAD,
            // kapanırken yeniden açıldıysa gizleme
            onStopped: () => !this.isOpen && this.root.hide(),
        });
    }

    destroy() {
        if (this._kapatId)
            GLib.source_remove(this._kapatId);
        this._kapatId = 0;
        if (this._grab)
            Main.popModal(this._grab);
        this._grab = null;
        this.root.destroy();
    }
}

// ------------------------------------------------------------------ Başlat menüsü
class StartMenu extends Modal {
    constructor(win) {
        super('win-start');
        this._win = win;
        this._sys = Shell.AppSystem.get_default();
        // menüden dışarı sürüklenen uygulama: masaüstüne kısayol, çubuğa sabitle
        const icinde = () => {
            const [px, py] = global.get_pointer();
            const [x, y] = this.box.get_transformed_position();
            return px >= x && px < x + this.box.width && py >= y && py < y + this.box.height;
        };
        this.root._delegate = {
            handleDragOver: src => !src?.app ? DND.DragMotionResult.CONTINUE
                : icinde() ? DND.DragMotionResult.NO_DROP : DND.DragMotionResult.COPY_DROP,
            acceptDrop: src => {
                if (!src?.app || icinde())
                    return false;
                const [px, py] = global.get_pointer();
                const m = this._monitor();
                if (px < m.x || px >= m.x + m.width || py < m.y || py >= m.y + m.height)
                    return false;
                this.close();
                if (cubukta(px, py))
                    this._win.cubugaBirak(src.app, px, py);
                else
                    this._win.masaustu.uygEkle(src.app, px - m.x, py - m.y);
                return true;
            },
        };

        // arama
        this._entry = new St.Entry({
            style_class: 'win-start-search', can_focus: true, x_expand: true,
            hint_text: cev('Uygulamaları, ayarları ve belgeleri ara'),
        });
        this._entry.set_primary_icon(icon('system-search-symbolic', 16, 'win-start-search-icon'));
        this._entry.clutter_text.connect('text-changed', () => this._onSearch());
        this._entry.clutter_text.connect('activate', () => this._activateSelected());
        this._entry.clutter_text.connect('key-press-event', (a, ev) => this._searchKey(ev));
        this.box.add_child(this._entry);

        // sayfalar
        this._pages = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        this.box.add_child(this._pages);
        this._home = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true, y_expand: true, style_class: 'win-start-page'});
        this._all = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true, y_expand: true, style_class: 'win-start-page'});
        this._search = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true, y_expand: true, style_class: 'win-start-page'});
        for (const p of [this._home, this._all, this._search])
            this._pages.add_child(p);

        // ana sayfa: sabitlenmişler + önerilenler
        this._home.add_child(this._header(cev('Sabitlenmiş'), cev('Tüm uygulamalar'), 'go-next-symbolic', () => this._show('all')));
        this._pinned = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-start-grid'});
        this._home.add_child(this._pinned);
        this._home.add_child(this._header(cev('Önerilenler')));
        this._recent = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-start-recent'});
        this._home.add_child(this._recent);

        // tüm uygulamalar
        this._all.add_child(this._header(cev('Tüm uygulamalar'), cev('Geri'), 'go-previous-symbolic', () => this._show('home'), true));
        this._allList = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-start-list'});
        this._all.add_child(this._scroll(this._allList));

        // arama sonuçları
        this._searchList = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-start-list'});
        this._araKutu = new St.BoxLayout({style_class: 'win-ara-kutu', x_expand: true, y_expand: true});
        this._araKutu.add_child(this._scroll(this._searchList));
        this._ayrinti = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-ayrinti', visible: false});
        this._araKutu.add_child(this._ayrinti);
        this._search.add_child(this._araKutu);

        // alt şerit: kullanıcı + güç
        const foot = new St.BoxLayout({style_class: 'win-start-footer', x_expand: true});
        const user = new St.Button({style_class: 'win-start-user', can_focus: true});
        const ub = new St.BoxLayout({style_class: 'win-start-user-box'});
        const foto = `/var/lib/AccountsService/icons/${GLib.get_user_name()}`;
        if (GLib.file_test(foto, GLib.FileTest.EXISTS))
            ub.add_child(new St.Widget({style_class: 'win-start-foto', width: 32, height: 32,
                style: `background-image: url("${GLib.filename_to_uri(foto, null)}");`}));
        else
            ub.add_child(icon('avatar-default-symbolic', 22, 'win-start-avatar'));
        ub.add_child(new St.Label({text: GLib.get_real_name() || GLib.get_user_name(), y_align: Clutter.ActorAlign.CENTER}));
        user.set_child(ub);
        user.connect('clicked', () => {
            this.close();
            lookupApp('gnome-users-panel.desktop', 'org.gnome.Settings.desktop')?.activate();
        });
        foot.add_child(user);
        foot.add_child(new St.Widget({x_expand: true}));
        this._powerBtn = new St.Button({style_class: 'win-start-power', can_focus: true, child: icon('system-shutdown-symbolic', 16)});
        this._powerBtn.connect('clicked', () => this._togglePower());
        foot.add_child(this._powerBtn);
        this.box.add_child(foot);
        this._results = [];
        this._sel = 0;
    }

    _header(text, btnText = null, btnIcon = null, fn = null, iconFirst = false) {
        const row = new St.BoxLayout({style_class: 'win-start-header', x_expand: true});
        row.add_child(new St.Label({text, style_class: 'win-start-title', y_align: Clutter.ActorAlign.CENTER, x_expand: true}));
        if (btnText) {
            const b = new St.Button({style_class: 'win-start-more', can_focus: true});
            const bb = new St.BoxLayout({style_class: 'win-more-box'});
            const ic = icon(btnIcon, 12);
            const lb = new St.Label({text: btnText, y_align: Clutter.ActorAlign.CENTER});
            if (iconFirst) {
                bb.add_child(ic);
                bb.add_child(lb);
            } else {
                bb.add_child(lb);
                bb.add_child(ic);
            }
            b.set_child(bb);
            b.connect('clicked', fn);
            row.add_child(b);
        }
        return row;
    }

    _scroll(child) {
        const sv = new St.ScrollView({
            style_class: 'win-start-scroll', x_expand: true, y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        sv.set_child(child);
        return sv;
    }

    _show(page) {
        const map = {home: this._home, all: this._all, search: this._search};
        for (const [k, p] of Object.entries(map)) {
            if (k === page) {
                p.show();
                p.opacity = 0;
                p.translation_x = page === 'all' ? 30 : page === 'home' && this._page === 'all' ? -30 : 0;
                p.ease({opacity: 255, translation_x: 0, duration: 180, mode: AM.EASE_OUT_QUAD});
            } else {
                p.hide();
            }
        }
        this._page = page;
    }

    _tile(app) {
        const b = new St.Button({style_class: 'win-app-tile', can_focus: true,
            button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE});
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-tile-box'});
        const ic = uygSimge(app, 32);
        ic.x_align = Clutter.ActorAlign.CENTER;
        v.add_child(ic);
        const lb = new St.Label({text: uygAd(app), style_class: 'win-tile-label', x_align: Clutter.ActorAlign.CENTER});
        lb.clutter_text.ellipsize = 3;     // Pango.EllipsizeMode.END
        v.add_child(lb);
        b.set_child(v);
        b.connect('clicked', (a, button) => button === 3 ? this._win.uygMenu(app) : this._launch(app));
        suruklenir(b, app);
        return b;
    }

    _row(gicon, title, sub, fn, app = null) {
        const b = new St.Button({style_class: 'win-app-row', can_focus: true, x_expand: true});
        const h = new St.BoxLayout({style_class: 'win-row-box', x_expand: true, x_align: Clutter.ActorAlign.START});
        h.add_child(app ? uygSimge(app, 24) : new St.Icon({gicon, icon_size: 24}));
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, y_align: Clutter.ActorAlign.CENTER});
        const t = new St.Label({text: title, style_class: 'win-row-title'});
        t.clutter_text.ellipsize = 3;
        v.add_child(t);
        if (sub)
            v.add_child(new St.Label({text: sub, style_class: 'win-row-sub'}));
        h.add_child(v);
        b.set_child(h);
        if (app) {
            b.button_mask = St.ButtonMask.ONE | St.ButtonMask.THREE;
            suruklenir(b, app);
        }
        b.connect('clicked', (a, button) => button === 3 ? this._win.uygMenu(app) : fn());
        return b;
    }

    _launch(app) {
        this.close();
        app.activate();
        this._win.bounce(app);
    }

    _pinnedApps() {
        const favs = AppFavorites.getAppFavorites().getFavorites();
        const list = [...favs];
        for (const app of Shell.AppUsage.get_default().get_most_used()) {
            if (list.length >= 18)
                break;
            if (!list.includes(app) && app.get_app_info()?.should_show())
                list.push(app);
        }
        for (const app of this._installed()) {
            if (list.length >= 18)
                break;
            if (!list.includes(app))
                list.push(app);
        }
        return list.slice(0, 18);
    }

    _installed() {
        if (!this._apps) {
            this._apps = this._sys.get_installed()
                .filter(i => i.should_show())
                .map(i => this._sys.lookup_app(i.get_id()))
                .filter(a => a)
                .sort((a, b) => uygAd(a).localeCompare(uygAd(b), dil.kod));
        }
        return this._apps;
    }

    _fill() {
        this._apps = this._sonlar = null;
        this._pinned.destroy_all_children();
        let row = null;
        this._pinnedApps().forEach((app, i) => {
            if (i % 6 === 0) {
                row = new St.BoxLayout({style_class: 'win-grid-row'});
                this._pinned.add_child(row);
            }
            row.add_child(this._tile(app));
        });

        this._recent.destroy_all_children();
        const files = recentFiles(6);
        if (!files.length)
            this._recent.add_child(new St.Label({text: cev('Son açılan dosya yok'), style_class: 'win-row-sub win-empty'}));
        for (let i = 0; i < files.length; i += 2) {
            const r = new St.BoxLayout({style_class: 'win-recent-row'});
            for (const f of files.slice(i, i + 2)) {
                const b = this._row(f.gicon, f.name, relTime(f.time), () => {
                    this.close();
                    launchUri(f.uri);
                });
                b.add_style_class_name('win-recent-item');
                r.add_child(b);
            }
            this._recent.add_child(r);
        }

        this._allList.destroy_all_children();
        let letter = null;
        for (const app of this._installed()) {
            const l = uygAd(app).charAt(0).toLocaleUpperCase(dil.kod);
            if (l !== letter) {
                letter = l;
                this._allList.add_child(new St.Label({text: l, style_class: 'win-letter'}));
            }
            this._allList.add_child(this._row(null, uygAd(app), null, () => this._launch(app), app));
        }
    }

    _onSearch() {
        const q = this._entry.get_text().trim().toLocaleLowerCase(dil.kod);
        if (!q) {
            this._show('home');
            return;
        }
        if (this._page !== 'search')
            this._show('search');
        const score = app => {
            const n = uygAd(app).toLocaleLowerCase(dil.kod);
            if (n.startsWith(q))
                return 0;
            if (n.split(/\s+/).some(w => w.startsWith(q)))
                return 1;
            if (n.includes(q))
                return 2;
            const info = app.get_app_info();
            const extra = [app.get_name(), info?.get_generic_name?.(), ...(info?.get_keywords?.() ?? []), info?.get_executable?.()]
                .filter(x => x).join(' ').toLocaleLowerCase(dil.kod);
            return extra.includes(q) ? 3 : -1;
        };
        this._ayrintiKim = null;
        const apps = this._installed().map(a => [score(a), a]).filter(([s]) => s >= 0)
            .sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, a]) => a);
        // disk her harfte değil, menü açıldıktan sonraki ilk aramada bir kez okunur
        this._sonlar ??= recentFiles(40);
        const files = this._sonlar.filter(f => f.name.toLocaleLowerCase(dil.kod).includes(q)).slice(0, 4);
        this._searchList.destroy_all_children();
        this._results = [];
        if (apps.length) {
            this._searchList.add_child(new St.Label({text: cev('En iyi eşleşme'), style_class: 'win-letter'}));
            for (const app of apps) {
                if (app === apps[1])
                    this._searchList.add_child(new St.Label({text: cev('Uygulamalar'), style_class: 'win-letter'}));
                const b = this._row(null, uygAd(app), cev('Uygulama'), () => this._launch(app), app);
                b.connect('notify::hover', () => b.hover && this._goster({app}));
                this._results.push([b, () => this._launch(app), {app}]);
                this._searchList.add_child(b);
            }
        }
        if (files.length) {
            this._searchList.add_child(new St.Label({text: cev('Dosyalar'), style_class: 'win-letter'}));
            for (const f of files) {
                const go = () => {
                    this.close();
                    launchUri(f.uri);
                };
                const b = this._row(f.gicon, f.name, relTime(f.time), go);
                b.connect('notify::hover', () => b.hover && this._goster({dosya: f, go}));
                this._results.push([b, go, {dosya: f, go}]);
                this._searchList.add_child(b);
            }
        }
        this._araKutu.get_first_child().vadjustment.value = 0;
        this._ayrinti.visible = this._results.length > 0;
        if (!this._results.length)
            this._searchList.add_child(new St.Label({text: cev('"{0}" için sonuç yok', this._entry.get_text()), style_class: 'win-row-sub win-empty'}));
        this._select(0);
    }

    _select(i) {
        if (!this._results.length)
            return;
        this._sel = (i + this._results.length) % this._results.length;
        this._results.forEach(([b], j) => {
            if (j === this._sel)
                b.add_style_class_name('selected');
            else
                b.remove_style_class_name('selected');
        });
        this._goster(this._results[this._sel][2]);
    }

    // sağdaki ayrıntı bölmesi: büyük simge, ad ve yapılabilecekler
    _goster(o) {
        const kim = o.app ?? o.dosya.uri;
        if (this._ayrintiKim === kim)
            return;
        this._ayrintiKim = kim;
        const a = this._ayrinti, orta = Clutter.ActorAlign.CENTER;
        a.destroy_all_children();
        const ic = o.app ? uygSimge(o.app, 64) : new St.Icon({gicon: o.dosya.gicon, icon_size: 64});
        ic.x_align = orta;
        a.add_child(ic);
        const ad = new St.Label({text: o.app ? uygAd(o.app) : o.dosya.name, style_class: 'win-ayrinti-ad', x_align: orta});
        ad.clutter_text.ellipsize = 3;
        a.add_child(ad);
        a.add_child(new St.Label({text: o.app ? cev('Uygulama') : relTime(o.dosya.time), style_class: 'win-row-sub', x_align: orta}));
        a.add_child(new St.Widget({style_class: 'win-ayrinti-cizgi', x_expand: true}));
        const ekle = (yazi, simgeAd, fn) => {
            const b = new St.Button({style_class: 'win-app-row', can_focus: true, x_expand: true});
            const h = new St.BoxLayout({style_class: 'win-row-box', x_expand: true, x_align: Clutter.ActorAlign.START});
            h.add_child(icon(simgeAd, 16));
            h.add_child(new St.Label({text: yazi, style_class: 'win-row-title', y_align: orta}));
            b.set_child(h);
            b.connect('clicked', fn);
            a.add_child(b);
        };
        if (!o.app) {
            ekle(cev('Aç'), 'document-open-symbolic', o.go);
            ekle(cev('Dosya konumunu aç'), 'folder-open-symbolic', () => {
                this.close();
                launchUri(o.dosya.file.get_parent().get_uri());
            });
            return;
        }
        const app = o.app, info = app.get_app_info(), favs = AppFavorites.getAppFavorites(), id = app.get_id();
        ekle(cev('Aç'), 'document-open-symbolic', () => this._launch(app));
        ekle(favs.isFavorite(id) ? cev('Görev çubuğundan kaldır') : cev('Görev çubuğuna sabitle'), 'view-pin-symbolic', () => {
            if (favs.isFavorite(id))
                favs.removeFavorite(id);
            else
                favs.addFavorite(id);
            this._ayrintiKim = null;
            this._goster(o);
        });
        for (const e of (info?.list_actions() ?? []).slice(0, 4)) {
            ekle(info.get_action_name(e), 'go-next-symbolic', () => {
                this.close();
                info.launch_action(e, global.create_app_launch_context(0, -1));
            });
        }
    }

    _searchKey(ev) {
        if (this._page !== 'search')
            return Clutter.EVENT_PROPAGATE;
        const k = ev.get_key_symbol();
        const yon = {[Clutter.KEY_Down]: 1, [Clutter.KEY_Up]: -1}[k];
        if (yon && this._results.length) {
            this._select(this._sel + yon);
            ensureActorVisibleInScrollView(this._araKutu.get_first_child(), this._results[this._sel][0]);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _activateSelected() {
        this._results[this._sel]?.[1]();
    }

    // güç düğmesinin üstüne açılan menü (kutunun içinde yer kaplamaz, taşmaz)
    _togglePower() {
        const sa = SystemActions.getDefault();
        const [x, y] = this._powerBtn.get_transformed_position();
        const o = (ad, simge, fn) => ({ad, simge, fn: () => {
            this.close();
            fn();
        }});
        this._win.sagTik.ac(x + this._powerBtn.width / 2, y - 4, [
            o(cev('Kilitle'), 'system-lock-screen-symbolic', () => sa.activateLockScreen()),
            o(cev('Oturumu kapat'), 'system-log-out-symbolic', () => sa.activateLogout()),
            o(cev('Uyku'), 'weather-clear-night-symbolic', () => sa.activateSuspend()),
            o(cev('Yeniden başlat'), 'system-reboot-symbolic', () => sa.activateRestart()),
            o(cev('Kapat'), 'system-shutdown-symbolic', () => sa.activatePowerOff()),
        ], St.Side.BOTTOM);
    }

    // menü açıkken görev çubuğuna basıldı: menü kapanırken o düğme de çalışsın (tek tık yeter)
    _disari(x, y, button) {
        let a = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
        if (!a || !Main.panel.contains(a))
            return;
        const mask = button === 3 ? St.ButtonMask.THREE : button === 1 ? St.ButtonMask.ONE : 0;
        for (; a && a !== Main.panel; a = a.get_parent()) {
            if (a === this._win._startBtn && button === 1 || a === this._win._searchBtn)
                return;
            if (a instanceof St.Button) {
                if (a.button_mask & mask)
                    a.emit('clicked', button);
                return;
            }
            if (a.menu?.toggle) {
                this._win.paneller?.takvimeGec?.(a);
                a.menu.toggle();
                return;
            }
        }
    }

    toggle(focusSearch = false) {
        if (this.isOpen)
            this.close();
        else
            this.open(focusSearch);
    }

    open() {
        if (Main.overview.visible)
            Main.overview.hide();
        this._fill();
        this._entry.set_text('');
        this._page = null;
        this._show('home');
        if (!super.open())
            return false;
        const m = this._monitor();
        this._win.cubuk.goster();
        const b = bosAlan(m);
        const [, natH] = this.box.get_preferred_height(640);
        const w = Math.min(640, b.w - 24), h = Math.min(natH, b.h - 24);
        this.box.set_size(w, h);
        const x = conf.yan === 'sag' ? b.x + b.w - w - 12 : dikey() || basta() ? b.x + 12 : Math.round((m.width - w) / 2);
        const y = !dikey() ? conf.yan === 'ust' ? b.y + 12 : b.y + b.h - h - 12 : basta() ? b.y + 12 : Math.round((m.height - h) / 2);
        this.box.set_position(x, y);
        this._yerlesti?.(m, b);
        this.box.opacity = 0;
        this.box.set(kayma(60));
        this.box.ease({opacity: 255, translation_x: 0, translation_y: 0, duration: 260, mode: AM.EASE_OUT_EXPO});
        this._entry.grab_key_focus();
        return true;
    }

    _kapanis() {
        return kayma(24);
    }

    // menü açıkken klavyeden yazılan her şey aramaya gider
    _key(ev) {
        const r = super._key(ev);
        if (r === Clutter.EVENT_STOP)
            return r;
        if (!this._entry.clutter_text.has_key_focus() && ev.get_key_unicode()) {
            this._entry.grab_key_focus();
            this._entry.clutter_text.event(ev, false);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }
}

// ------------------------------------------------------------------ Yerleşim şablonları (Super+Z)
const SABLONLAR = [
    [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
    [[0, 0, 0.66, 1], [0.66, 0, 0.34, 1]],
    [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]],
    [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
    [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
];

// yerleşim kartları: her bölge için pick(bölge) çağrılır; bölge düğmelerini döndürür
function snapKartlari(box, pick) {
    const CW = 104, CH = 66, G = 3;
    const zones = [];
    for (const layout of SABLONLAR) {
        const card = new St.Widget({style_class: 'win-snap-card', width: CW + 2 * 6, height: CH + 2 * 6});
        for (const z of layout) {
            const b = new St.Button({style_class: 'win-snap-zone', can_focus: true, reactive: true});
            // bölgeler arasında G piksel boşluk; kart kenarına değen tarafta boşluk yok
            const x0 = z[0] * CW + (z[0] > 0 ? G / 2 : 0);
            const x1 = (z[0] + z[2]) * CW - (z[0] + z[2] < 0.999 ? G / 2 : 0);
            const y0 = z[1] * CH + (z[1] > 0 ? G / 2 : 0);
            const y1 = (z[1] + z[3]) * CH - (z[1] + z[3] < 0.999 ? G / 2 : 0);
            b.set_position(6 + Math.round(x0), 6 + Math.round(y0));
            b.set_size(Math.round(x1 - x0), Math.round(y1 - y0));
            b.connect('clicked', () => pick(z));
            card.add_child(b);
            zones.push([b, z]);
        }
        box.add_child(card);
    }
    return zones;
}

// Pencere sürüklenirken ekranın üstünden inen yerleşim çubuğu (Windows 11'deki gibi)
class SnapCubugu {
    constructor() {
        this.box = new St.BoxLayout({style_class: 'win-snap', visible: false});
        this._zones = snapKartlari(this.box, () => {});
        Main.layoutManager.addTopChrome(this.box);
        this._ids = [
            global.display.connect('grab-op-begin', (d, w, op) => {
                if ((op & ~Meta.GrabOp.WINDOW_FLAG_UNCONSTRAINED) === Meta.GrabOp.MOVING &&
                    w?.get_window_type() === Meta.WindowType.NORMAL)
                    this._basla(w);
            }),
            global.display.connect('grab-op-end', () => this._bitir()),
        ];
    }

    _basla(w) {
        this._dur();
        this._w = w;
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
            this._bak();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _bak() {
        const [px, py] = global.get_pointer();
        const m = Main.layoutManager.monitors.find(o => px >= o.x && px < o.x + o.width && py >= o.y && py < o.y + o.height);
        if (!m)
            return;
        const b = this.box;
        const acik = this._acik;
        const ust = conf.yan === 'ust' && m === Main.layoutManager.primaryMonitor ? kalinlik() : 0;
        if (!acik && py < m.y + 12) {
            const [, bw] = b.get_preferred_width(-1);
            b.set_position(Math.round(m.x + (m.width - bw) / 2), m.y + ust + 8);
            b.remove_all_transitions();
            b.show();
            b.opacity = 0;
            b.translation_y = -90;
            b.ease({opacity: 255, translation_y: 0, duration: 200, mode: AM.EASE_OUT_QUINT});
            this._acik = true;
        } else if (acik && py > b.y + b.height + 50) {
            this._gizle();
        }
        this._secili = null;
        for (const [z, bolge] of this._zones) {
            const [x, y] = z.get_transformed_position();
            const on = this._acik && px >= x && px < x + z.width && py >= y && py < y + z.height;
            z[on ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('hover');
            if (on)
                this._secili = bolge;
        }
    }

    _gizle() {
        this._acik = false;
        this.box.remove_all_transitions();
        this.box.ease({opacity: 0, translation_y: -40, duration: 120, onStopped: () => !this._acik && this.box.hide()});
    }

    _dur() {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
    }

    _bitir() {
        if (!this._id)
            return;
        this._dur();
        const [w, z] = [this._w, this._secili];
        this._w = this._secili = null;
        if (this._acik)
            this._gizle();
        if (z)
            placeWindow(w, z);
    }

    destroy() {
        this._dur();
        this._ids.forEach(id => global.display.disconnect(id));
        this.box.destroy();
    }
}

// Görev çubuğu düğmesinin üstünde canlı pencere küçük resimleri
class Onizleme {
    constructor() {
        this.box = new St.BoxLayout({style_class: 'win-onizleme', reactive: true, track_hover: true, visible: false});
        Main.layoutManager.addTopChrome(this.box);
        this.box.connect('notify::hover', () => this.box.hover ? this._iptal() : this.ayril());
    }

    _iptal() {
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
    }

    _bekle(ms, fn) {
        this._iptal();
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._id = 0;
            fn();
            return GLib.SOURCE_REMOVE;
        });
    }

    gir(btn) {
        if (this._btn === btn)
            this._iptal();
        else
            this._bekle(this._btn ? 80 : 400, () => this.goster(btn));
    }

    ayril() {
        this._bekle(260, () => this.gizle());
    }

    goster(btn) {
        this._iptal();
        const wins = btn.pencereler();
        if (!wins.length || !btn.actor.get_stage()) {
            this.gizle();
            return;
        }
        const ilk = !this._btn;
        this._btn = btn;
        this.box.destroy_all_children();
        const m = Main.layoutManager.primaryMonitor;
        const d = dikey();
        this.box.orientation = d ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        const W = d ? 220 : Math.min(220, Math.floor((m.width - 60) / wins.length) - 28);
        const H = d ? Math.max(40, Math.min(132, Math.floor((m.height - 60) / wins.length) - 56)) : 132;
        for (const w of wins)
            this.box.add_child(this._kart(btn, w, W, H));
        this.box.show();
        const [, bw] = this.box.get_preferred_width(-1);
        const [, bh] = this.box.get_preferred_height(-1);
        this.box.set_position(...yaninda(btn.actor, bw, bh, 8));
        this.box.remove_all_transitions();
        if (ilk) {
            this.box.opacity = 0;
            this.box.set(kayma(16));
        }
        this.box.ease({opacity: 255, translation_x: 0, translation_y: 0, duration: 160, mode: AM.EASE_OUT_QUINT});
    }

    _kart(btn, w, W, H) {
        const kart = new St.Button({style_class: 'win-oniz-kart', width: W + 20});
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-oniz-ic'});
        const ust = new St.BoxLayout({style_class: 'win-oniz-ust', height: 28});
        ust.add_child(uygSimge(btn.app, 16));
        const ad = new St.Label({text: w.get_title() ?? '', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        ad.clutter_text.ellipsize = 3;
        ust.add_child(ad);
        const x = new St.Button({style_class: 'win-oniz-kapat', child: icon('window-close-symbolic', 14)});
        x.connect('clicked', () => w.delete(global.get_current_time()));
        ust.add_child(x);
        v.add_child(ust);
        const f = w.get_frame_rect(), b = w.get_buffer_rect();
        const s = Math.min(W / Math.max(1, f.width), H / Math.max(1, f.height), 1);
        const alan = new St.Widget({width: W, height: H});
        const kes = new St.Widget({clip_to_allocation: true, width: Math.round(f.width * s), height: Math.round(f.height * s)});
        kes.set_position(Math.round((W - f.width * s) / 2), Math.round((H - f.height * s) / 2));
        const klon = new Clutter.Clone({source: w.get_compositor_private()});
        klon.set_size(b.width * s, b.height * s);
        klon.set_position((b.x - f.x) * s, (b.y - f.y) * s);
        kes.add_child(klon);
        alan.add_child(kes);
        v.add_child(alan);
        kart.set_child(v);
        kart.connect('clicked', () => {
            this.gizle();
            Main.activateWindow(w);
        });
        return kart;
    }

    // düğmenin pencereleri değişti
    tazele(btn) {
        if (this._btn === btn)
            this.goster(btn);
    }

    gizle() {
        this._iptal();
        if (!this._btn)
            return;
        this._btn = null;
        this.box.ease({opacity: 0, duration: 100, onStopped: () => {
            if (this._btn)
                return;
            this.box.hide();
            this.box.destroy_all_children();
        }});
    }

    destroy() {
        this._iptal();
        this._btn = null;
        this.box.destroy();
    }
}

class SnapLayouts extends Modal {
    constructor() {
        super('win-snap');
        this.box.orientation = Clutter.Orientation.HORIZONTAL;
        snapKartlari(this.box, z => {
            const w = this._window;
            this.close();
            if (w)
                placeWindow(w, z);
        });
    }

    show() {
        const w = global.display.focus_window;
        if (!w || w.get_window_type() !== Meta.WindowType.NORMAL)
            return;
        this._window = w;
        if (!super.open())
            return;
        const m = this._monitor();
        const f = w.get_frame_rect();
        const [, bw] = this.box.get_preferred_width(-1);
        const x = Math.max(8, Math.min(m.width - bw - 8, f.x - m.x + f.width / 2 - bw / 2));
        const y = Math.max(8, f.y - m.y + 12);
        this.box.set_position(Math.round(x), Math.round(y));
        this.box.opacity = 0;
        this.box.translation_y = -10;
        this.box.ease({opacity: 255, translation_y: 0, duration: 180, mode: AM.EASE_OUT_QUAD});
    }
}

function placeWindow(w, z) {
    const wa = Main.layoutManager.getWorkAreaForMonitor(w.get_monitor());
    if (w.is_fullscreen())
        w.unmake_fullscreen();
    if (w.get_maximize_flags) {
        if (w.get_maximize_flags())
            w.unmaximize();
    } else if (w.get_maximized()) { // GNOME 48
        w.unmaximize(Meta.MaximizeFlags.BOTH);
    }
    const x = Math.round(wa.x + z[0] * wa.width), y = Math.round(wa.y + z[1] * wa.height);
    const ww = Math.round(z[2] * wa.width), hh = Math.round(z[3] * wa.height);
    // büyütmeden çıkış animasyonu bitince yerine otursun
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 30, () => {
        if (w.get_compositor_private())      // bu arada kapanmadıysa
            w.move_resize_frame(true, x, y, ww, hh);
        return GLib.SOURCE_REMOVE;
    });
    Main.activateWindow(w);
}

// ------------------------------------------------------------------ Görev çubuğu uygulama düğmesi
class TaskButton {
    constructor(bar, app) {
        this._bar = bar;
        this.app = app;
        this.actor = new St.Button({style_class: 'win-task-app', can_focus: true, track_hover: true,
            button_mask: St.ButtonMask.ONE | St.ButtonMask.TWO | St.ButtonMask.THREE});
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-task-box'});
        this._kutu = v;
        this._icon = uygSimge(app, simgeBoy());
        this._icon.set_pivot_point(0.5, 0.5);
        this._icon.x_align = Clutter.ActorAlign.CENTER;
        v.add_child(this._icon);
        this._dot = new St.Widget({style_class: 'win-task-dot', width: 1, opacity: 0, x_align: Clutter.ActorAlign.CENTER});
        v.add_child(this._dot);
        this.actor.set_child(v);
        suruklenir(this.actor, app);
        this.actor.connect('clicked', (b, button) => this._click(button));
        // basınca simge küçülür, bırakınca (Windows 11'de) yaylanır
        this.actor.connect('notify::pressed', () => {
            const p = this.actor.pressed;
            this._icon.remove_all_transitions();
            this._icon.ease({scale_x: p ? 0.82 : 1, scale_y: p ? 0.82 : 1, duration: p ? 90 : 280,
                mode: p || mod.on ? AM.EASE_OUT_QUAD : AM.EASE_OUT_BACK});
        });
        this.actor.connect('notify::hover', () => {
            this._cizgi();
            const h = this.actor.hover, on = this._bar.oniz;
            const pen = this._windows().length > 0;
            this._bar.tooltip(this.actor, uygAd(app), h && !pen);
            if (h && pen)
                on.gir(this);
            else
                on.ayril();
        });
        this.actor.connect('key-press-event', (a, ev) => this._tus(ev));
        this.actor.connect('notify::allocation', () => this._iconGeometry());
        this._winId = app.connect('windows-changed', () => {
            this.update();
            this._bar.oniz.tazele(this);
        });
        this.update();
    }

    pencereler() {
        return this._windows();
    }

    // simge ve düğme ölçüsü; varsayılan boyda ölçüleri stil dosyası verir
    boy(dar) {
        const n = simgeBoy(), ozel = !!(conf.kalin || conf.simgeBoy);
        this._icon.icon_size = n;
        const olcu = ozel ? n + (dar ? 10 : 18) : -1;
        this.actor.set_size(dikey() ? -1 : olcu, dikey() && ozel ? n + 14 : -1);
        this._kutu.y_align = ozel || dikey() ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL;
    }

    _windows() {
        return this.app.get_windows().filter(w => !w.skip_taskbar);
    }

    update() {
        const wins = this._windows();
        const focused = Shell.WindowTracker.get_default().focus_app === this.app && wins.some(w => w.has_focus());
        this.actor[wins.length ? 'add_style_class_name' : 'remove_style_class_name']('running');
        this.actor[focused ? 'add_style_class_name' : 'remove_style_class_name']('focused');
        this.actor[wins.length > 1 ? 'add_style_class_name' : 'remove_style_class_name']('coklu');
        if (focused || !wins.length)
            this.actor.remove_style_class_name('dikkat');
        this._odak = focused;
        this._acik = wins.length > 0;
        this._cizgi();
        this._iconGeometry();
    }

    // alttaki çalışıyor çizgisi: uzayıp kısalarak hareket eder
    _cizgi() {
        const dikkat = this.actor.has_style_class_name('dikkat');
        const tam = dikey() ? kalinlik() - 12 : 48;
        const w = !this._acik ? 0 : mod.on ? (this._odak || this.actor.hover || dikkat ? tam : tam - 10)
            : this._odak || dikkat ? 18 : 6;
        if (w === this._cizgiW)
            return;
        this._cizgiW = w;
        this._dot.remove_all_transitions();
        // genişlik hiç 0 olmaz: GNOME 48 yuvarlak köşeli 0 genişliği çizerken çöküyor
        this._dot.ease({width: w || 1, opacity: w ? 255 : 0, duration: 220, mode: AM.EASE_OUT_QUINT});
    }

    dikkat() {
        this.actor.add_style_class_name('dikkat');
        this._cizgi();
    }

    // küçültülen pencere bu simgeye doğru uçsun
    _iconGeometry() {
        if (!this.actor.get_stage())
            return;
        const [x, y] = this.actor.get_transformed_position();
        const [w, h] = this.actor.get_transformed_size();
        const rect = new Mtk.Rectangle({x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h)});
        for (const win of this._windows())
            win.set_icon_geometry(rect);
    }

    bounce() {
        this._icon.remove_all_transitions();
        this._icon.ease({
            scale_x: 0.8, scale_y: 0.8, duration: 90, mode: AM.EASE_OUT_QUAD,
            onComplete: () => this._icon.ease({scale_x: 1, scale_y: 1, duration: 260, mode: AM.EASE_OUT_BACK}),
        });
    }

    // klavyeyle gelinmişken: menü tuşu, Alt+Shift+ok ile yer değiştirme, Esc ile çıkış
    _tus(ev) {
        const k = ev.get_key_symbol(), m = ev.get_state();
        const yon = {[Clutter.KEY_Left]: -1, [Clutter.KEY_Up]: -1, [Clutter.KEY_Right]: 1, [Clutter.KEY_Down]: 1}[k];
        if (k === Clutter.KEY_Menu || k === Clutter.KEY_F10 && m & SHIFT) {
            this._bar.uygMenu(this.app, this.actor);
        } else if (yon && m & SHIFT && m & Clutter.ModifierType.MOD1_MASK) {
            const f = AppFavorites.getAppFavorites(), id = this.app.get_id();
            const i = f.getFavorites().indexOf(this.app) + yon;
            if (f.isFavorite(id) && i >= 0 && i < f.getFavorites().length) {
                f.moveFavoriteToPos(id, i);
                this.actor.grab_key_focus();
            }
        } else if (yon) {
            this.actor.get_parent().navigate_focus(this.actor, yon > 0 ? St.DirectionType.TAB_FORWARD : St.DirectionType.TAB_BACKWARD, false);
        } else if (k === Clutter.KEY_Escape) {
            global.display.focus_default_window(global.get_current_time());
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _click(button) {
        this._bar.tooltip(this.actor, null, false);
        const [gx, gy, tuslar] = global.get_pointer();
        if (button === 3) {
            this._bar.oniz.gizle();
            const ilk = this._windows()[0];
            if (tuslar & SHIFT && ilk)
                Main.wm._windowMenuManager.showWindowMenuForWindow(ilk, Meta.WindowMenuType.WM, new Mtk.Rectangle({x: gx, y: gy, width: 1, height: 1}));
            else
                this._bar.uygMenu(this.app, this.actor);
            return;
        }
        const wins = this._windows();
        // Ctrl: grubun pencereleri sırayla
        if (tuslar & CTRL && wins.length > 1) {
            this._bar.oniz.gizle();
            Main.activateWindow(wins.at(-1));
            return;
        }
        if (button === 2 || tuslar & SHIFT || !wins.length) {
            this.bounce();
            if (wins.length)
                this.app.open_new_window(-1);
            else
                this.app.activate();
            return;
        }
        // birden çok pencere: Windows gibi önizlemeden seçtir
        if (wins.length > 1) {
            this._bar.oniz.goster(this);
            return;
        }
        this._bar.oniz.gizle();
        if (wins[0].has_focus())
            wins[0].minimize();
        else
            Main.activateWindow(wins[0]);
    }

    destroy() {
        this.app.disconnect(this._winId);
        this.actor.destroy();
    }
}

// ------------------------------------------------------------------ Ana sınıf
export class Pencereler {
    // dir: live/<damga> (derlenmiş şema burada)
    // surum: 10 ya da 11
    constructor(dir, surum = 11) {
        try {
            this._kur(dir, surum);
        } catch (e) {
            this._yarim = true;
            this.destroy();      // o ana dek kurulanlar kalkar, ayarlar geri yazılır
            throw e;
        }
    }

    _kur(dir, surum) {
        this._dir = dir;
        mod.on = surum === 10;
        applySettings();
        this._uyg = new Uygulamalar();
        const CH = kalinlik();
        this._sys = Shell.AppSystem.get_default();
        this._tracker = Shell.WindowTracker.get_default();
        this._buttons = new Map();
        this.sagTik = new SagTik();
        this.oniz = new Onizleme();
        this.ayar = new (ayarSinifi(Modal))(() => this.cubukDegisti());
        this.kutu = kutular(Modal);
        this.cubuk = new Cubuk(() => this.sagTik.acik || this.masaustu?.menuAcik || this.oniz._btn ||
            [this.start, this.pano, this.snap, this.ayar, ...this.kutu.hepsi].some(p => p?.isOpen) ||
            !!global.stage.key_focus && Main.panel.contains(global.stage.key_focus));
        this.snapCubugu = mod.on ? null : new SnapCubugu();     // Windows 10'da yok

        // --- görev çubuğu parçaları
        this._startBtn = new St.Button({style_class: 'panel-button win-start-btn', can_focus: true,
            button_mask: St.ButtonMask.ONE | St.ButtonMask.THREE,
            child: new St.Icon({gicon: simge(mod.on ? 'basla10-symbolic' : 'basla'), icon_size: mod.on ? 18 : 26, style_class: 'win-start-icon'})});
        this._startBtn.set_pivot_point(0.5, 0.5);
        this._startBtn.connect('clicked', (b, button) => {
            if (button === 3) {
                this._gucMenu();
                return;
            }
            const ic = this._startBtn.child;
            ic.set_pivot_point(0.5, 0.5);
            ic.scale_x = ic.scale_y = 0.78;
            ic.ease({scale_x: 1, scale_y: 1, duration: 300, mode: AM.EASE_OUT_BACK});
            this.start.toggle();
        });
        this._searchBtn = new St.Button({style_class: 'win-search', can_focus: true, y_align: Clutter.ActorAlign.CENTER});
        const sb = new St.BoxLayout({style_class: 'win-search-box', x_expand: true, x_align: Clutter.ActorAlign.START});
        sb.add_child(icon('system-search-symbolic', 16));
        this._araYazi = new St.Label({text: cev(mod.on ? 'Aramak için buraya yazın' : 'Ara'), y_align: Clutter.ActorAlign.CENTER});
        sb.add_child(this._araYazi);
        this._searchBtn.set_child(sb);
        this._searchBtn.x_align = Clutter.ActorAlign.START;
        this._searchBtn.connect('clicked', () => this.start.toggle(true));
        // Şerit, sol kutuda sıfır genişlikli bir tutucunun çocuğu: konumunu _yerlestir()
        // hesaplar (ortala, sağdaki simgelere çarpacaksa sola kay / daralt).
        this._tutucu = new St.Widget({style_class: 'win-tutucu', width: 0, height: CH});
        this._serit = new St.BoxLayout({style_class: 'win-serit', height: CH});
        this._tutucu.add_child(this._serit);
        this._serit.add_child(this._startBtn);
        this._serit.add_child(this._searchBtn);
        this._tasks = new St.BoxLayout({style_class: 'win-tasks'});
        this._serit.add_child(this._tasks);
        this._tasma = new St.Button({style_class: 'win-task-app', visible: false, child: icon('view-more-horizontal-symbolic', 16)});
        this._tasma.connect('clicked', () => {
            this._cubuktan(this._tasma, (this._gizli ?? []).map(b => ({ad: uygAd(b.app), fn: () => b.app.activate()})));
        });
        this._serit.add_child(this._tasma);
        this._viewBtn = new St.Button({style_class: 'win-task-app win-taskview', can_focus: true,
            child: new St.Icon({gicon: simge(mod.on ? 'gorev10-symbolic' : 'gorev-gorunumu'), icon_size: mod.on ? 18 : 24})});
        this._viewBtn.connect('clicked', () => {
            if (this.start.isOpen)
                this.start.close();
            Main.overview.toggle();
        });
        this._viewBtn.connect('notify::hover', () => this.tooltip(this._viewBtn, cev('Görev Görünümü'), this._viewBtn.hover));
        this._tasks.add_child(this._viewBtn);

        // iki satırlı saat
        this._clockBox = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-clock', y_align: Clutter.ActorAlign.CENTER});
        this._time = new St.Label({style_class: 'win-clock-time', x_align: Clutter.ActorAlign.END});
        this._date = new St.Label({style_class: 'win-clock-date', x_align: Clutter.ActorAlign.END});
        this._clockBox.add_child(this._time);
        this._clockBox.add_child(this._date);
        this._wallClock = new GnomeDesktop.WallClock();
        this._wallClockId = this._wallClock.connect('notify::clock', () => this._tick());
        this._tick();

        this._deskBtn = new St.Button({style_class: 'win-show-desktop', can_focus: true, y_expand: true});
        this._deskBtn.connect('clicked', () => this._showDesktop());

        // gizli simgeler oku + bildirim düğmesi
        this._ok = new St.Button({style_class: 'panel-button win-ok', can_focus: true, child: icon('pan-up-symbolic', 14)});
        this._ok.connect('clicked', () => {
            confYaz({tepsi: !conf.tepsi});
            this._tepsi();
        });
        this._ok.connect('notify::hover', () => this.tooltip(this._ok, conf.tepsi ? cev('Simgeleri gizle') : cev('Gizli simgeleri göster'), this._ok.hover));
        const zilKutu = new St.BoxLayout({style_class: 'win-zil-kutu', y_align: Clutter.ActorAlign.CENTER});
        zilKutu.add_child(mod.on ? new St.Icon({gicon: simge('bildirim10-symbolic'), icon_size: 18})
            : icon('preferences-system-notifications-symbolic', 16));
        this._sayi = new St.Label({style_class: 'win-zil-sayi', visible: false, y_align: Clutter.ActorAlign.CENTER});
        zilKutu.add_child(this._sayi);
        this._zil = new St.Button({style_class: 'panel-button win-zil', can_focus: true, child: zilKutu});
        this._zil.connect('clicked', () => this.paneller?.bildirimler());
        this._zil.connect('notify::hover', () => this.tooltip(this._zil, cev('Bildirimler'), this._zil.hover));
        // saat ile zil Windows'taki gibi tek düğme görünür: birinin üstüne gelince ikisi birden ağarır
        const saat = Main.panel.statusArea.dateMenu;
        if (saat && !mod.on) {
            const ikiz = () => {
                const v = saat.hover || this._zil.hover || saat.menu.isOpen;
                for (const a of [saat, this._zil])
                    a[v ? 'add_style_class_name' : 'remove_style_class_name']('win-ikiz');
            };
            saat.add_style_class_name('win-saat');
            this._ikizIds = [[saat, saat.connect('notify::hover', ikiz)], [saat.menu, saat.menu.connect('open-state-changed', ikiz)]];
            this._zil.connect('notify::hover', ikiz);
        }
        const mt = Main.messageTray;
        this._zilIds = ['source-added', 'source-removed', 'queue-changed'].map(sig => [mt, mt.connect(sig, () => this._say())]);
        // sessizdeyken gelen ya da okunan bildirim kuyruğa uğramaz: sayıyı kaynakların kendisi bildirir
        const izle = k => k.connectObject('notify::count', () => this._say(), this._sayi);
        mt.getSources().forEach(izle);
        this._zilIds.push([mt, mt.connect('source-added', (t, k) => izle(k))]);
        const gosterge = Main.panel.statusArea.dateMenu?._indicator;
        if (gosterge)
            this._zilIds.push([gosterge, gosterge.connect('notify::visible', () => this._say())]);
        this._say();
        this._dikkatIds = ['window-demands-attention', 'window-marked-urgent'].map(sig =>
            global.display.connect(sig, (d, w) => {
                if (!w.has_focus())
                    this._buttons.get(this._tracker.get_window_app(w))?.dikkat();
            }));
        this._sagSira = Main.panel._rightBox.get_children();

        this.start = new StartMenu(this);
        this.snap = new SnapLayouts();
        if (!mod.on) {
            this.pano = new (panoSinifi(Modal, {recentFiles, relTime, launchUri}))(this);
            this._panoD = new PanoDugme(this.pano);
            this._panoD.actor.connect('notify::hover', () => this.tooltip(this._panoD.actor, cev('Widget\'lar'), this._panoD.actor.hover));
        }
        this.masaustu = new Masaustu();
        this.masaustu.uygSec = () => {
            this.start.open();
            if (!mod.on)
                this.start._show('all');
        };
        this._tasks._delegate = {
            handleDragOver: src => src?.app ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.CONTINUE,
            acceptDrop: src => !!src?.app && this.cubugaBirak(src.app, ...global.get_pointer()),
        };
        this._panelMenuId = Main.panel.connect('captured-event', (a, ev) => {
            // (panelin pencere sürükleme hareketi button-press-event'i yutuyor)
            if (ev.type() !== Clutter.EventType.BUTTON_PRESS || ev.get_button() !== 3)
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = ev.get_coords();
            // yalnız çubuğun boş yeri; düğmelerin kendi sağ tık işi var
            const alt = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y);
            if (alt?.get_parent() && alt !== Main.panel && !Main.panel.get_children().includes(alt) && alt !== Main.layoutManager.panelBox)
                return Clutter.EVENT_PROPAGATE;
            this._cubukMenu(x, y);
            return Clutter.EVENT_STOP;
        });
        this._sagEk = Main.panel._rightBox.connect('child-added', () => this._tepsiSonra());
        this._yerIds = [Main.panel._rightBox, Main.panel._leftBox, Main.panel].map(o =>
            [o, o.connect('notify::allocation', () => this._yerSonra())]);

        // --- olaylar
        this._favId = AppFavorites.getAppFavorites().connect('changed', () => this._refresh());
        this._stateId = this._sys.connect('app-state-changed', () => this._refresh());
        this._focusId = this._tracker.connect('notify::focus-app', () => this._updateAll());
        this._winFocusId = global.display.connect('notify::focus-window', () => this._updateAll());
        this._monId = Main.layoutManager.connect('monitors-changed', () => this._movePanel());
        this._pbId = Main.layoutManager.panelBox.connect('notify::height', () => this._movePanel());
        this._sessionId = Main.sessionMode.connect('updated', () => this._session());

        // Super tuşu: Genel Bakış yerine Başlat
        // (GNOME'unki ilk bağlanandır; başka eklentilerinkine dokunulmaz)
        this._asilSuper = GObject.signal_handler_find(global.display, {signalId: 'overlay-key'});
        if (this._asilSuper)
            GObject.signal_handler_block(global.display, this._asilSuper);
        this._overlayId = global.display.connect('overlay-key', () => {
            const yut = GLib.get_monotonic_time() - superKapatti < 700000;
            superKapatti = 0;
            if (!Main.sessionMode.isLocked && !yut)
                this.start.toggle();
        });

        this.tuslar = new Kisayollar(this, dir, placeWindow);
        this.gorev = new Gorev(this);
        this._blur();
        this._session();
        this._refresh();
        try {
            this.paneller = new Paneller(this._zil, this.tooltip.bind(this));
        } catch (e) {
            logError(e, 'Windows11: paneller');
        }
    }

    _say() {
        const n = Main.messageTray.getSources().reduce((t, s) => t + (s.unseenCount ?? 0), 0);
        this._sayi.text = n > 9 ? '9+' : `${n}`;
        this._sayi.visible = n > 0;
        this._zil[n > 0 ? 'add_style_class_name' : 'remove_style_class_name']('yeni');
    }

    _tepsiSonra() {
        if (this._tepsiId)
            return;
        // Bazı eklentiler kendilerini boşta (idle) yerleştirir: onlardan sonra
        this._tepsiId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
            this._tepsiId = 0;
            this._tepsi();
            return GLib.SOURCE_REMOVE;
        });
    }

    // sağ taraf: ^ | eklenti simgeleri | ağ-ses-pil | saat | bildirim | masaüstü şeridi
    _tepsi() {
        if (this._bitti || Main.sessionMode.isLocked)
            return;
        const p = Main.panel, box = p._rightBox;
        const qs = p.statusArea.quickSettings?.container, dm = p.statusArea.dateMenu?.container;
        const pano = this._panoD?.actor;
        const bizim = [pano, this._ok, qs, dm, this._zil, this._deskBtn];
        const diger = box.get_children().filter(c => !bizim.includes(c));
        this._sakli ??= new Set();
        // Kutunun içindeki düğme gizliyse (kullanılmayan erişilebilirlik, klavye… simgeleri) orada simge yoktur
        const dolu = c => c.child?.visible ?? true;
        this._izli ??= new Set();
        for (const c of diger) {
            if (c.child && !this._izli.has(c.child)) {
                this._izli.add(c.child);
                c.child.connectObject('notify::visible', () => this._tepsiSonra(),
                    'destroy', o => this._izli.delete(o), this._tasma);
            }
        }
        for (const c of diger) {
            // görünmeyenlere (eklentinin kendi gizlediği) dokunma
            if (!conf.tepsi && c.visible) {
                c.hide();
                this._sakli.add(c);
                c.connectObject('destroy', () => this._sakli.delete(c), this._ok);
            } else if (conf.tepsi && this._sakli.has(c)) {
                c.disconnectObject(this._ok);
                c.show();
                this._sakli.delete(c);
            }
        }
        this._ok.visible = diger.some(c => dolu(c) && (c.visible || this._sakli.has(c)));
        this._ok.child.icon_name = conf.tepsi ? 'pan-end-symbolic' : 'pan-up-symbolic';
        this.cubuk.menuler();
        [pano, this._ok, ...diger, qs, dm, this._zil, this._deskBtn].filter(c => c?.get_parent() === box)
            .forEach((c, i) => {
                if (box.get_child_at_index(i) !== c)
                    box.set_child_at_index(c, i);
            });
        this._yerSonra();
    }

    _yerSonra() {
        if (this._yerId)
            return;
        this._yerId = GLib.idle_add(GLib.PRIORITY_HIGH_IDLE, () => {
            this._yerId = 0;
            this._yerlestir();
            return GLib.SOURCE_REMOVE;
        });
    }

    // çubuk ayarları değişti: her şeyi yeni yer ve boya göre diz
    cubukDegisti() {
        if (this._bitti)
            return;
        this.cubuk.uygula();
        this._panoYeri();
        this._saatAyar();
        this._tepsi();
        this._yerlestir();
    }

    // Widget düğmesi ortalı dizilimde en başta, başa yaslanınca (Windows'taki gibi) tepsinin yanında
    _panoYeri() {
        const a = this._panoD?.actor, p = Main.panel;
        if (!a)
            return;
        const yuva = basta() ? p._rightBox : p._leftBox;
        if (a.get_parent() !== yuva) {
            a.get_parent()?.remove_child(a);
            yuva.insert_child_at_index(a, 0);
        }
        a.visible = conf.panoDugme !== false && !Main.sessionMode.isLocked;
        this._panoD.dikey(dikey());
    }

    _saatAyar() {
        const d = dikey();
        this._wallClock.force_seconds = !!conf.saniye;
        this._date.visible = conf.tarih !== false;
        this._clockBox.set({x_expand: d, x_align: d ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL});
        for (const a of [this._time, this._date])
            a.x_align = d ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.END;
        this._tick();
    }

    _yerlestir() {
        const p = Main.panel;
        if (this._bitti || !this._tutucu.get_stage() || Main.sessionMode.isLocked)
            return;
        const sol = basta(), d = dikey(), k = kalinlik();
        // uzunluk: yatayda en, dikeyde boy
        const uz = a => (d ? a.get_preferred_height(k) : a.get_preferred_width(-1))[1];
        const yon = d ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        const W = d ? p.height : p.width;
        this._serit.orientation = this._tasks.orientation = yon;
        this._serit.set_size(d ? k : -1, d ? -1 : k);
        const diger = p._leftBox.get_children().filter(c => c !== this._tutucu && c.visible).reduce((t, c) => t + uz(c), 0);
        const sagN = uz(p._rightBox);
        const bas = mod.on ? 0 : sol ? 6 : diger ? diger + 12 : 6;
        const yer = W - sagN - bas - 8 - (sol ? diger : 0);
        const btns = [...this._buttons.values()];
        const n = simgeBoy(), kutu = !['simge', 'yok'].includes(conf.arama) && !d;
        this._startBtn.child.icon_size = mod.on ? Math.round(n * 0.75) : n;
        this._viewBtn.child.icon_size = mod.on ? Math.round(n * 0.75) : n - 2;
        this._viewBtn.visible = conf.gorevDugme !== false;
        this._searchBtn.visible = conf.arama !== 'yok';
        this._searchBtn.x_align = d ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.START;
        this._searchBtn.child.x_align = d ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START;
        btns.forEach(b => {
            b.actor.show();
            b.boy(false);
        });
        this._tasma.hide();
        this._araYazi.visible = kutu;
        this._searchBtn[kutu ? 'remove_style_class_name' : 'add_style_class_name']('dar');
        this._serit.remove_style_class_name('dar');
        const en = () => uz(this._serit);
        if (kutu && en() > yer) {
            this._araYazi.hide();
            this._searchBtn.add_style_class_name('dar');
        }
        if (en() > yer) {
            this._serit.add_style_class_name('dar');
            btns.forEach(b => b.boy(true));
        }
        this._gizli = [];
        while (en() > yer && btns.length > 1) {
            const b = btns.pop();
            b.actor.hide();
            this._gizli.unshift(b);
            this._tasma.show();
        }
        const w = en();
        const x = sol ? bas : Math.max(bas, Math.min((W - w) / 2, W - sagN - 8 - w));
        const tut = sol ? Math.round(w) + 6 : 0;
        this._tutucu.set_size(d ? k : tut, d ? tut : k);
        // ilk yerleşimden önce kutu geçersiz sayı döner; GNOME 48 onu çizmeye kalkınca çöküyor
        const kap = this._tutucu.get_allocation_box(), t0 = d ? kap.y1 : kap.x1;
        const yeni = Math.round(x - (Number.isFinite(t0) ? t0 : 0));
        this._serit.set_position(d ? 0 : yeni, d ? yeni : 0);
        for (const b of this._buttons.values())
            b.update();
    }

    // görev çubuğuna bırakılan uygulama: sabitle ya da sabitlenmişler arasında yerini değiştir
    cubugaBirak(app, x, y) {
        const favs = AppFavorites.getAppFavorites(), id = app.get_id();
        const sol = favs.getFavorites().filter(a => a !== app).filter(a => {
            const b = this._buttons.get(a)?.actor;
            const [bx, by] = b?.get_transformed_position() ?? [];
            return b?.visible && (dikey() ? by + b.height / 2 < y : bx + b.width / 2 < x);
        }).length;
        if (favs.isFavorite(id))
            favs.moveFavoriteToPos(id, sol);
        else
            favs.addFavoriteAtPos(id, sol);
        return true;
    }

    // uygulama düğmesine / Başlat kutucuğuna sağ tık
    uygMenu(app, actor = null) {
        const favs = AppFavorites.getAppFavorites();
        const id = app.get_id();
        const wins = app.get_windows().filter(w => !w.skip_taskbar);
        const info = app.get_app_info();
        const kapat = () => this.start.close();
        const items = [
            ...(info?.list_actions() ?? []).slice(0, 6).map(a => ({ad: info.get_action_name(a), fn: () => {
                kapat();
                info.launch_action(a, global.create_app_launch_context(0, -1));
            }})),
        ];
        if (items.length)
            items.push(null);
        items.push({ad: uygAd(app), simge: 'window-new-symbolic', fn: () => {
            kapat();
            if (app.can_open_new_window())
                app.open_new_window(-1);
            else
                app.activate();
        }});
        items.push(favs.isFavorite(id)
            ? {ad: cev('Görev çubuğundan kaldır'), simge: 'view-pin-symbolic', fn: () => favs.removeFavorite(id)}
            : {ad: cev('Görev çubuğuna sabitle'), simge: 'view-pin-symbolic', fn: () => favs.addFavorite(id)});
        items.push(this.masaustu.uygVar(app)
            ? {ad: cev('Masaüstünden kaldır'), simge: 'user-desktop-symbolic', fn: () => this.masaustu.uygKaldir(app)}
            : {ad: cev('Masaüstüne ekle'), simge: 'user-desktop-symbolic', fn: () => this.masaustu.uygEkle(app)});
        if (wins.length) {
            items.push({ad: wins.length > 1 ? cev('Tüm pencereleri kapat') : cev('Pencereyi kapat'), simge: 'window-close-symbolic',
                fn: () => wins.forEach(w => w.delete(global.get_current_time()))});
        }
        if (actor) {
            this._cubuktan(actor, items);
        } else {
            const [x, y] = global.get_pointer();
            this.sagTik.ac(x, y, items);
        }
    }

    // çubuktaki bir öğenin yanında menü
    _cubuktan(oge, items) {
        this.cubuk.goster();
        this.sagTik.ac(...menuNokta(...oge.get_transformed_position()), items, menuYani());
    }

    // Başlat'a sağ tık / Super+X
    _gucMenu() {
        const ac = (...ids) => () => lookupApp(...ids)?.activate();
        const sa = SystemActions.getDefault();
        this.start.close();
        this._cubuktan(this._startBtn, [
            {ad: cev('Yüklü uygulamalar'), fn: () => uygAc(['org.gnome.Software.desktop', 'gnome-applications-panel.desktop'], 'Mağaza')},
            {ad: cev('Güç Seçenekleri'), fn: ac('gnome-power-panel.desktop')},
            {ad: cev('Sistem'), fn: ac('gnome-system-panel.desktop', 'org.gnome.Settings.desktop')},
            {ad: cev('Ağ Bağlantıları'), fn: ac('gnome-wifi-panel.desktop')},
            {ad: cev('Disk Yönetimi'), fn: () => uygAc(['org.gnome.DiskUtility.desktop'], 'Disk Yönetimi')},
            {ad: cev('Olay Görüntüleyicisi'), fn: () => uygAc(['org.gnome.Logs.desktop'], 'Olay Görüntüleyicisi')},
            {ad: cev('Terminal'), fn: () => terminalAc()},
            null,
            {ad: cev('Görev Yöneticisi'), fn: () => gorevYoneticisi()},
            {ad: cev('Ayarlar'), fn: ac('org.gnome.Settings.desktop')},
            {ad: cev('Dosya Gezgini'), fn: () => lookupApp('org.gnome.Nautilus.desktop')?.open_new_window(-1)},
            {ad: cev('Ara'), fn: () => this.start.open()},
            {ad: cev('Çalıştır'), fn: () => this.kutu.calistir.open()},
            null,
            {ad: cev('Kapat veya oturumu kapat'), alt: [
                {ad: cev('Oturumu kapat'), fn: () => sa.activateLogout()},
                {ad: cev('Uyku'), fn: () => sa.activateSuspend()},
                {ad: cev('Kapat'), fn: () => sa.activatePowerOff()},
                {ad: cev('Yeniden başlat'), fn: () => sa.activateRestart()}]},
            {ad: cev('Masaüstü'), fn: () => this._showDesktop()},
        ]);
    }

    _hizala(hiza) {
        confYaz({hiza});
        this.cubukDegisti();
    }

    // görev çubuğunun boş yerine sağ tık
    _cubukMenu(x, y) {
        this.sagTik.ac(...menuNokta(x, y), [
            ...mod.on ? [] : [
                {ad: cev('Simgeleri ortala'), secili: conf.hiza !== 'sol', fn: () => this._hizala('orta')},
                {ad: cev(dikey() ? 'Simgeleri yukarı yasla' : 'Simgeleri sola yasla'), secili: conf.hiza === 'sol', fn: () => this._hizala('sol')},
                null],
            {ad: cev('Masaüstünü göster'), simge: 'user-desktop-symbolic', fn: () => this._showDesktop()},
            {ad: cev('Görev Yöneticisi'), simge: 'utilities-system-monitor-symbolic',
                fn: () => gorevYoneticisi()},
            null,
            {ad: cev('Görev çubuğu ayarları'), simge: 'preferences-system-symbolic', fn: () => this.ayar.open()},
            // yalnız ayrı sürümde: dil buradan da değişir
            ...dil.degisti ? [null, {ad: cev('Dil'), simge: 'preferences-desktop-locale-symbolic',
                alt: DILLER.map(([k, ad]) => ({ad, secili: dil.kod === k, fn: () => dilSec(k)}))}] : [],
        ], menuYani());
    }

    _blur() {
        try {
            const dark = mod.on || new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('color-scheme') === 'prefer-dark';
            if (this.pano)
                this.pano.cam.add_effect_with_name('win11-win-blur', new Shell.BlurEffect({mode: Shell.BlurMode.BACKGROUND, radius: 50, brightness: dark ? 0.7 : 1}));
            this._startBlur = new Shell.BlurEffect({mode: Shell.BlurMode.BACKGROUND, radius: 50, brightness: dark ? 0.7 : 1});
            this.start.cam.add_effect_with_name('win11-win-blur', this._startBlur);
        } catch (e) {
            logError(e, 'Windows11: bulanıklık');
        }
        const koyu = mod.on || new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('color-scheme') === 'prefer-dark';
        this.cubuk.koyu(koyu);
        this.ayar.koyu(koyu);
    }

    setDark(dark) {
        dark ||= mod.on;
        this.cubuk.koyu(dark);
        this.ayar.koyu(dark);
        if (this._startBlur)
            this._startBlur.brightness = dark ? 0.7 : 1;
        if (GNOME < 49)
            gtkYaz();
    }

    _tick() {
        const now = GLib.DateTime.new_now_local();
        this._time.text = saatYaz(now, !!conf.saniye, dikey());
        this._date.text = kisaTarih(new Date(), dikey());
    }

    tooltip(actor, text, show) {
        if (this._tipId) {
            GLib.source_remove(this._tipId);
            this._tipId = 0;
        }
        if (!show || !text) {
            this._tip?.ease({opacity: 0, duration: 100, onStopped: () => this._tip?.hide()});
            return;
        }
        this._tipId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
            this._tipId = 0;
            if (!this._tip) {
                this._tip = new St.Label({style_class: 'win-tooltip', visible: false});
                Main.layoutManager.addTopChrome(this._tip);
            }
            this._tip.text = text;
            this._tip.show();
            const [, tw] = this._tip.get_preferred_width(-1);
            const [, th] = this._tip.get_preferred_height(-1);
            this._tip.set_position(...yaninda(actor, tw, th, 10));
            this._tip.opacity = 0;
            this._tip.ease({opacity: 255, duration: 120});
            return GLib.SOURCE_REMOVE;
        });
    }

    bounce(app) {
        this._buttons.get(app)?.bounce();
    }

    _refresh() {
        const favs = AppFavorites.getAppFavorites().getFavorites();
        const running = this._sys.get_running();
        const want = [...favs];
        // çalışanlar: önceki sıralarını korusun, yeniler sona
        const prev = [...this._buttons.keys()].filter(a => !favs.includes(a) && running.includes(a));
        for (const a of [...prev, ...running])
            if (!want.includes(a))
                want.push(a);
        for (const [app, btn] of this._buttons) {
            if (!want.includes(app)) {
                btn.destroy();
                this._buttons.delete(app);
            }
        }
        want.forEach((app, i) => {
            let btn = this._buttons.get(app);
            if (!btn) {
                btn = new TaskButton(this, app);
                this._buttons.set(app, btn);
                this._tasks.add_child(btn.actor);
                btn.actor.opacity = 0;
                btn.actor.ease({opacity: 255, duration: 200});
            }
            this._tasks.set_child_at_index(btn.actor, i + 1);
            btn.update();
        });
        this._yerSonra();
    }

    _updateAll() {
        for (const b of this._buttons.values())
            b.update();
    }

    // en sağdaki ince şerit: tüm pencereleri küçült / geri getir
    _showDesktop() {
        const ws = global.workspace_manager.get_active_workspace();
        const wins = ws.list_windows().filter(w => w.get_window_type() === Meta.WindowType.NORMAL && !w.skip_taskbar);
        const shown = wins.filter(w => !w.minimized);
        if (shown.length) {
            this._hidden = shown;
            shown.forEach(w => w.minimize());
        } else if (this._hidden?.length) {
            this._hidden.forEach(w => {
                try {
                    w.unminimize();
                } catch {}
            });
            const last = this._hidden[0];
            this._hidden = null;
            try {
                Main.activateWindow(last);
            } catch {}
        }
    }

    _movePanel() {
        if (this._bitti || Main.sessionMode.isLocked)
            return;
        this.cubuk.uygula();
    }

    // kilit ekranı: duvar kağıdı net, saat yukarıda; parola sorulurken bulanıklaşır
    _kilit() {
        const d = Main.screenShield?._dialog;
        if (!d?._adjustment || !d._clock || !d._backgroundGroup || d._winKilit)
            return;
        d._winKilit = true;
        const asil = d._setTransitionProgress;
        // kilitliyken kapatılırsak GNOME'un kendi görünümü geri gelir (kilit açılınca bu pencere zaten yok edilir)
        const yok = d.connect('destroy', () => (this._kilitGeri = null));
        this._kilitGeri = () => {
            this._kilitGeri = null;
            d.disconnect(yok);
            delete d._updateBackgroundEffects;
            delete d._setTransitionProgress;
            delete d._winKilit;
            d._setTransitionProgress(d._adjustment.value);
            d._updateBackgroundEffects();
        };
        const zemin = () => {
            const p = d._adjustment.value, k = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            for (const w of d._backgroundGroup)
                w.get_effect('blur')?.set({brightness: 1 - 0.4 * p, radius: 90 * k * p});
        };
        d._updateBackgroundEffects = zemin;
        d._setTransitionProgress = p => {
            asil.call(d, p);
            d._clock.translation_y -= Math.round(d.height * 0.21);
            zemin();
        };
        d._setTransitionProgress(d._adjustment.value);
    }

    // kilit ekranında GNOME düzeni, açılınca yine Windows düzeni
    _session() {
        const locked = Main.sessionMode.isLocked;
        for (const a of [this._tutucu, this._deskBtn, this._ok, this._zil, this._panoD?.actor])
            a?.set({visible: !locked});
        if (locked) {
            this._kilit();
            this.cubuk.uygula();
            return;
        }
        const p = Main.panel;
        p.statusArea.activities?.container.hide();
        if (this._tutucu.get_parent() !== p._leftBox)
            p._leftBox.insert_child_at_index(this._tutucu, 0);
        this._panoYeri();
        this._saatAyar();
        // saat sağa: sistem simgelerinden sonra, en sonda masaüstü şeridi
        const dm = p.statusArea.dateMenu;
        if (dm) {
            dm.container.get_parent()?.remove_child(dm.container);
            // başka eklentilerin saatin yanına koydukları da saatle birlikte gelsin
            this._ortadan ??= [];
            for (const c of p._centerBox.get_children()) {
                p._centerBox.remove_child(c);
                p._rightBox.add_child(c);
                this._ortadan.push(c);
            }
            p._rightBox.add_child(dm.container);
            dm.add_style_class_name('win-clock-button');
            if (!this._clockBox.get_parent()) {
                dm._clockDisplay.hide();
                dm._clockDisplay.get_parent().insert_child_above(this._clockBox, dm._clockDisplay);
            }
        }
        for (const a of [this._ok, this._zil, this._deskBtn]) {
            a.get_parent()?.remove_child(a);
            p._rightBox.add_child(a);
        }
        this._tepsi();
        this._tepsiSonra();
        this._movePanel();
        this._yerSonra();
    }

    destroy(hot = false) {
        this._bitti = true;
        // Her adım ayrı denenir: biri olmazsa (yarım kurulum, başka eklentinin bozduğu bir yer) gerisi yine geri alınır
        const adim = f => {
            try {
                f();
            } catch (e) {
                if (!this._yarim)
                    logError(e, 'Windows11: kapanış');
            }
        };
        const kopar = l => (l ?? []).forEach(([o, id]) => adim(() => o.disconnect(id)));
        const p = Main.panel, dm = p.statusArea.dateMenu;
        for (const id of [this._yerId, this._tepsiId, this._tipId])
            if (id)
                GLib.source_remove(id);
        this._yerId = this._tepsiId = this._tipId = 0;
        kopar([...this._yerIds ?? [], ...this._ikizIds ?? [], ...this._zilIds ?? [],
            ...(this._dikkatIds ?? []).map(id => [global.display, id]),
            ...[[p, this._panelMenuId], [p._rightBox, this._sagEk], [AppFavorites.getAppFavorites(), this._favId],
                [this._sys, this._stateId], [this._tracker, this._focusId], [global.display, this._winFocusId],
                [global.display, this._overlayId], [Main.layoutManager, this._monId], [Main.layoutManager.panelBox, this._pbId],
                [Main.sessionMode, this._sessionId], [this._wallClock, this._wallClockId]].filter(([, id]) => id)]);
        this._wallClock = null;
        for (const c of ['win-saat', 'win-ikiz'])
            dm?.remove_style_class_name(c);
        this._sakli?.forEach(c => adim(() => {
            c.disconnectObject(this._ok);
            c.show();
        }));
        adim(() => this._kilitGeri?.());
        for (const k of [this.ayar, ...this.kutu?.hepsi ?? [], this.cubuk, this.gorev, this.paneller, this.masaustu, this.snapCubugu,
            this.oniz, this.sagTik, this.tuslar])
            adim(() => k?.destroy());
        if (this._asilSuper)
            adim(() => GObject.signal_handler_unblock(global.display, this._asilSuper));
        this._tip?.destroy();
        for (const b of this._buttons?.values() ?? [])
            adim(() => b.destroy());
        this._buttons?.clear();
        for (const k of [this.start, this.snap, this._panoD, this.pano])
            adim(() => k?.destroy());

        adim(() => {
            if (!dm || !this._clockBox)
                return;
            this._clockBox.get_parent()?.remove_child(this._clockBox);
            dm._clockDisplay.show();
            dm.remove_style_class_name('win-clock-button');
            dm.container.get_parent()?.remove_child(dm.container);
            p._centerBox.insert_child_at_index(dm.container, 0);
            for (const c of this._ortadan ?? []) {
                if (c.get_parent() === p._rightBox) {
                    p._rightBox.remove_child(c);
                    p._centerBox.add_child(c);
                }
            }
        });
        for (const a of [this._clockBox, this._tutucu, this._deskBtn, this._ok, this._zil])
            adim(() => a?.destroy());
        adim(() => this._sagSira?.filter(c => p._rightBox.get_children().includes(c)).forEach((c, i) => p._rightBox.set_child_at_index(c, i)));
        p.statusArea.activities?.container.show();
        Main.layoutManager._updateBoxes();
        adim(() => this._uyg?.destroy());
        if (!hot)
            temizle();
    }
}
