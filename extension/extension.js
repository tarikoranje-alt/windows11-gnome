// Yükleyici: asıl kod live/<damga>/core.js içinde. install.sh yeni bir
// sürümü live/ altına kopyalayıp live/SURUM dosyasını güncelleyince, oturumu
// kapatmaya gerek kalmadan eski sürüm kapatılıp yenisi yüklenir.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

// kabuk kaç saniyedir çalışıyor
function kabukYasi() {
    try {
        const oku = y => new TextDecoder().decode(GLib.file_get_contents(y)[1]);
        return parseFloat(oku('/proc/uptime')) - oku('/proc/self/stat').split(') ').pop().split(' ')[19] / 100;
    } catch {
        return Infinity;
    }
}

export default class Yukleyici extends Extension {
    enable() {
        this._giris();
        this._live = GLib.build_filenamev([this.path, 'live']);
        this._stamp = null;
        this._token = {};
        this._load();
        const f = Gio.File.new_for_path(GLib.build_filenamev([this._live, 'SURUM']));
        this._mon = f.monitor_file(Gio.FileMonitorFlags.NONE, null);
        this._mon.connect('changed', () => {
            if (this._wait)
                GLib.source_remove(this._wait);
            this._wait = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => {
                this._wait = 0;
                if (this._readStamp() !== this._stamp)
                    this._load(true);
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    disable() {
        this._girisBitti();
        this._token = null;
        this._mon?.cancel();
        this._mon = null;
        if (this._wait)
            GLib.source_remove(this._wait);
        this._wait = 0;
        this._core?.disable(false);
        this._core = null;
    }

    // oturum açılırken Genel Bakış yerine doğrudan masaüstü gelsin; yalnızca o açılış için
    _giris() {
        if (!Main.sessionMode.hasOverview)
            return;
        if (!Main.layoutManager._startingUp) {
            // GNOME 51 eklentileri bazen açılış biter bitmez yüklüyor: oturum yeni açıldıysa yine masaüstüne dön
            if (Main.overview.visible && kabukYasi() < 20)
                Main.overview.hide();
            return;
        }
        // GNOME açılış canlandırmasına bizden önce başladıysa bitmesini bekle, sonra masaüstüne dön
        const basladi = Main.overview.visible;
        if (!basladi)
            Main.sessionMode.hasOverview = false;
        this._girisId = Main.layoutManager.connect('startup-complete', () => {
            this._girisBitti();
            if (basladi)
                Main.overview.hide();
        });
    }

    _girisBitti() {
        if (!this._girisId)
            return;
        Main.layoutManager.disconnect(this._girisId);
        this._girisId = 0;
        Main.sessionMode.hasOverview = true;
    }

    _readStamp() {
        try {
            const [, b] = GLib.file_get_contents(GLib.build_filenamev([this._live, 'SURUM']));
            return new TextDecoder().decode(b).trim();
        } catch {
            return null;
        }
    }

    async _load(hot = false) {
        const token = this._token;
        const stamp = this._readStamp();
        if (!stamp)
            return;
        const dir = GLib.build_filenamev([this._live, stamp]);
        let mod;
        try {
            mod = await import(`file://${dir}/core.js`);
        } catch (e) {
            logError(e, `Windows11: ${stamp} yüklenemedi`);
            return;
        }
        if (token !== this._token)       // bu arada kapatıldı
            return;
        if (this._core) {
            this._core.disable(hot);
            this._core = null;
        }
        this._stamp = stamp;
        const core = new mod.Core(this, dir);
        try {
            core.enable();
        } catch (e) {
            logError(e, `Windows11: ${stamp} açılamadı`);
            try {
                core.disable(false);
            } catch {}
            return;
        }
        this._core = core;
        log(`Windows11: sürüm ${stamp} yüklendi${hot ? ' (canlı)' : ''}`);
        this._cleanup(stamp);
    }

    _cleanup(keep) {
        try {
            const en = Gio.File.new_for_path(this._live).enumerate_children('standard::name,standard::type', 0, null);
            let info;
            while ((info = en.next_file(null))) {
                const name = info.get_name();
                if (info.get_file_type() === Gio.FileType.DIRECTORY && name !== keep)
                    GLib.spawn_command_line_async(`rm -rf ${GLib.shell_quote(GLib.build_filenamev([this._live, name]))}`);
            }
        } catch {}
    }
}
