// Sistem uygulamalarını Windows 11 düzenine sokar (Ayarlar, Görev Yöneticisi, Saat, Not Defteri,
// Terminal, Hesap Makinesi, Dosya Gezgini). Asıl iş win-uyg.py'de: değiştirilmiş arayüz dosyalarını önbelleğe
// yazar. Burada yalnızca yeni açılan uygulamalara G_RESOURCE_OVERLAYS değişkeni verilir;
// uygulamaların kendi dosyalarına dokunulmaz, tema kapanınca değişken silinir.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const AD = 'G_RESOURCE_OVERLAYS';
const DIR = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const HEDEF = GLib.build_filenamev([GLib.get_user_cache_dir(), 'win11', 'uyg']);
const BETIK = GLib.build_filenamev([DIR, 'win-uyg.py']), DAMGA = `${HEDEF}.damga`;
const BIZIM = `/org/gnome=${HEDEF}/org/gnome`;
// güncellenirse düzen dosyaları yeniden üretilir (win-uyg.py denenmemiş sürüme dokunmaz)
const IZLENEN = ['/usr/bin/gnome-control-center', '/usr/bin/gnome-system-monitor', '/usr/bin/gnome-clocks',
    '/usr/bin/gnome-text-editor', '/usr/bin/ptyxis', '/usr/bin/gnome-calculator', '/usr/bin/nautilus',
    ...['64', '', '/x86_64-linux-gnu', '/aarch64-linux-gnu'].map(e => `/usr/lib${e}/libadwaita-1.so.0`)
        .filter(y => GLib.file_test(y, GLib.FileTest.EXISTS)).slice(0, 1)];

function cagir(ad, yol, arayuz, islev, arg) {
    Gio.DBus.session.call(ad, yol, arayuz, islev, arg, null, Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
        try {
            c.call_finish(r);
        } catch (e) {
            console.warn(`Windows11: ${islev}: ${e.message}`);
        }
    });
}

// kabuğun açtığı uygulamalar + D-Bus/systemd'nin başlattıkları
function ortam(deger) {
    if (deger)
        GLib.setenv(AD, deger, true);
    else
        GLib.unsetenv(AD);
    cagir('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'UpdateActivationEnvironment',
        new GLib.Variant('(a{ss})', [{[AD]: deger ?? ''}]));
    const sd = ['org.freedesktop.systemd1', '/org/freedesktop/systemd1', 'org.freedesktop.systemd1.Manager'];
    if (deger)
        cagir(...sd, 'SetEnvironment', new GLib.Variant('(as)', [[`${AD}=${deger}`]]));
    else
        cagir(...sd, 'UnsetEnvironment', new GLib.Variant('(as)', [[AD]]));
}

export const uygCss = () => new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([DIR, 'win-uyg.css']))[1]);

export function uygTemizle() {
    if (GLib.getenv(AD) === BIZIM)
        ortam(null);
}

export class Uygulamalar {
    constructor() {
        // değişken bizden önce başka bir iş için konmuşsa karışma
        const var_ = GLib.getenv(AD);
        if (var_ && var_ !== BIZIM)
            return;
        this._uret();
        this._mons = [];
        for (const y of IZLENEN) {
            try {       // izlenemeyen bir dosya bütün görünümü düşürmesin
                const m = Gio.File.new_for_path(y).monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
                m.connect('changed', () => this._sonra());
                this._mons.push(m);
            } catch (e) {
                console.warn(`Windows11: ${y} izlenemiyor: ${e.message}`);
            }
        }
    }

    _sonra() {
        // güncelleme sırasında açılan uygulama eski düzen dosyasını görmesin
        if (GLib.getenv(AD) === BIZIM)
            ortam(null);
        if (this._id)
            GLib.source_remove(this._id);
        this._id = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._id = 0;
            this._uret();
            return GLib.SOURCE_REMOVE;
        });
    }

    // üretilen dosyaları etkileyen her şeyin özeti: aynıysa betiği yeniden çalıştırmaya gerek yok
    _damga(arg) {
        const l = [BETIK, GLib.build_filenamev([DIR, 'win-uyg.json']), GLib.build_filenamev([DIR, 'dil.txt']), ...IZLENEN];
        return JSON.stringify([arg, ...l.map(y => {
            try {
                const o = Gio.File.new_for_path(y).query_info('time::modified,standard::size', Gio.FileQueryInfoFlags.NONE, null);
                return [y, o.get_attribute_uint64('time::modified'), o.get_size()];
            } catch {
                return [y];
            }
        })]);
    }

    _uret() {
        const foto = `/var/lib/AccountsService/icons/${GLib.get_user_name()}`;
        const arg = [HEDEF, GLib.get_real_name() || GLib.get_user_name(), GLib.file_test(foto, GLib.FileTest.EXISTS) ? foto : '', GLib.get_language_names()[0]];
        const damga = this._damga(arg);
        try {
            if (GLib.file_test(`${HEDEF}/org/gnome`, GLib.FileTest.IS_DIR) && new TextDecoder().decode(GLib.file_get_contents(DAMGA)[1]) === damga) {
                ortam(BIZIM);
                return;
            }
        } catch {}
        GLib.unlink(DAMGA);
        let p;
        try {
            p = Gio.Subprocess.new([GLib.find_program_in_path('python3') ?? '/usr/bin/python3', '-I', BETIK, ...arg], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        } catch (e) {
            logError(e, 'Windows11: uygulama düzeni');
            return;
        }
        p.communicate_utf8_async(null, null, (o, r) => {
            try {
                const [, cikti, uyari] = o.communicate_utf8_finish(r);
                // tanınmayan uygulama sürümleri olağan; yalnız betik başarısız olduysa günlüğe düşer
                if (!o.get_successful())
                    console.warn(`Windows11: uygulama düzeni: ${uyari.trim().slice(-600)}`);
                const oldu = o.get_successful() && cikti.trim() === BIZIM;
                if (oldu)
                    GLib.file_set_contents(DAMGA, damga);
                if (!this._bitti)
                    ortam(oldu ? BIZIM : null);
            } catch (e) {
                logError(e, 'Windows11: uygulama düzeni');
            }
        });
    }

    destroy() {
        this._bitti = true;
        this._mons?.forEach(m => m.cancel());
        if (this._id)
            GLib.source_remove(this._id);
        this._id = 0;
    }
}
