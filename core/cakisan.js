// Aynı işi yapan eklentiler (Ubuntu ve Zorin'in kendi çubuğu, Dash to Dock, masaüstü simgeleri…) Windows 11 açıkken
// kapatılır, Windows 11 kapanınca geri açılır. Hangilerini bizim kapattığımız onbellek/cakisan.json'da durur.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const BIZ = 'windows11@tarik';
const DOSYA = GLib.build_filenamev([GLib.get_user_cache_dir(), 'win11', 'cakisan.json']);
const CAKISAN = [
    /^ubuntu-dock@/, /^dash-to-(dock|panel)@/, /^ding@/, /^gtk4-ding@/, /^desktop-icons@/, /^tiling-assistant@/, /^tilingshell@/,
    /^arcmenu@/, /^blur-my-shell@/, /^just-perfection-/, /^dash2dock-/, /^zorin-(taskbar|menu|dash|desktop-icons|hide-|dynamic-panel|tiling)/,
];

const oku = () => {
    try {
        return JSON.parse(new TextDecoder().decode(GLib.file_get_contents(DOSYA)[1]));
    } catch {
        return [];
    }
};
const listede = (anahtar, u) => global.settings.get_strv(anahtar).includes(u);

export class Cakisanlar {
    constructor() {
        this._id = 0;
        // eklentiler tek tek yüklenir: sonradan açılan da yakalanır
        this._sinyal = Main.extensionManager.connect('extension-state-changed', () => this._sonra());
        this._sonra();
    }

    _sonra() {
        this._id ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => {
            this._id = 0;
            this._kapat();
            return GLib.SOURCE_REMOVE;
        });
    }

    _kapat() {
        const acik = Main.extensionManager.getUuids().filter(u => CAKISAN.some(r => r.test(u)))
            .filter(u => [1, 6, 7].includes(Main.extensionManager.lookup(u)?.state) && Main.extensionManager.lookup(u).enabled !== false);
        if (!acik.length)
            return;
        const kayit = oku();
        for (const u of acik) {
            if (!kayit.some(([k]) => k === u))
                kayit.push([u, listede('enabled-extensions', u)]);
        }
        GLib.mkdir_with_parents(GLib.path_get_dirname(DOSYA), 0o755);
        GLib.file_set_contents(DOSYA, JSON.stringify(kayit));       // kapatmadan önce: çökse de geri alınabilsin
        for (const u of acik)
            Main.extensionManager.disableExtension(u);
    }

    // geri: yalnız eklentimiz gerçekten kapatılınca. GNOME başka bir eklenti kapanırken bizi de
    // kapatıp açar, oturum kapanırken de kapatır; o zaman dokunulmaz
    destroy() {
        Main.extensionManager.disconnect(this._sinyal);
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
        if (listede('enabled-extensions', BIZ) && !listede('disabled-extensions', BIZ))
            return;
        for (const [u] of oku())
            Main.extensionManager.enableExtension(u);
        try {
            Gio.File.new_for_path(DOSYA).delete(null);
        } catch {}
    }
}
