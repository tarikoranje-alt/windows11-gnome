// Başlat'ta bütün dosyalarda arama: işi ara.py yapar, burada başlatılıp sonuçları okunur.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const BETIK = GLib.build_filenamev([GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), 'ara.py']);

// yaz(): her sonuç için {uri, file, name, gicon, klasor}. Dönen işlev aramayı durdurur.
export function dosyaAra(aranan, yaz) {
    let p = null, id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {       // yazarken her harfte başlamasın
        id = 0;
        try {
            p = Gio.Subprocess.new([GLib.find_program_in_path('python3') ?? '/usr/bin/python3', '-I', BETIK, aranan, GLib.get_home_dir()],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        } catch (e) {
            logError(e, 'Windows11: arama');
            return GLib.SOURCE_REMOVE;
        }
        const g = new Gio.DataInputStream({base_stream: p.get_stdout_pipe()});
        const oku = () => g.read_line_async(GLib.PRIORITY_DEFAULT_IDLE, null, (o, r) => {
            let s = null;
            try {
                [s] = o.read_line_finish_utf8(r);
            } catch {}
            if (s === null || !p)
                return;
            const {yol, klasor} = JSON.parse(s), file = Gio.File.new_for_path(yol), ust = GLib.path_get_dirname(yol);
            yaz({uri: file.get_uri(), file, name: file.get_basename(),
                gicon: klasor ? new Gio.ThemedIcon({name: 'folder'}) : Gio.content_type_get_icon(Gio.content_type_guess(yol, null)[0]),
                klasor: ust.replace(GLib.get_home_dir(), '~')});
            oku();
        });
        oku();
        return GLib.SOURCE_REMOVE;
    });
    return () => {
        if (id)
            GLib.source_remove(id);
        id = 0;
        p?.force_exit();
        p = null;
    };
}
