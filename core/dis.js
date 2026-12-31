// Kendi görünümünü kullanan uygulamalar: Flatpak'lar ve Chromium tabanlı tarayıcılar.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {confYaz} from './win-ortak.js';
import {cev} from './dil.js';

const DIR = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const IZIN = GLib.build_filenamev([GLib.get_user_data_dir(), 'flatpak', 'overrides', 'global']);
const KAYIT = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11-tarayici.json']);
const EK = ['xdg-config/gtk-4.0', 'xdg-config/gtk-3.0'];

function izinDosyasi(islev) {
    const k = new GLib.KeyFile();
    k.set_list_separator(';'.charCodeAt(0));
    try {
        k.load_from_file(IZIN, GLib.KeyFileFlags.KEEP_COMMENTS);
    } catch (e) {
        if (!e.matches(GLib.FileError, GLib.FileError.NOENT))
            throw e;
    }
    let l = [];
    try {
        l = k.get_string_list('Context', 'filesystems');
    } catch {}
    const yeni = islev(l);
    if (yeni.length === l.length)
        return;
    if (yeni.length)
        k.set_string_list('Context', 'filesystems', yeni);
    else
        k.remove_key('Context', 'filesystems');
    if (!yeni.length && !k.get_keys('Context')[0].length)
        k.remove_group('Context');
    if (k.get_groups()[0].length || k.to_data()[0].trim()) {
        GLib.mkdir_with_parents(GLib.path_get_dirname(IZIN), 0o755);
        GLib.file_set_contents(IZIN, k.to_data()[0]);
    } else {
        GLib.unlink(IZIN);
    }
}

// Flatpak uygulamaları renk dosyamızı salt okunur görsün. Kullanıcının kendi yazdığı izin varsa ona dokunulmaz.
// Dönen: bizim eklediklerimiz (geri alırken yalnız bunlar silinir)
export function flatpakAc() {
    const eklenen = [];
    if (!GLib.find_program_in_path('flatpak'))
        return eklenen;
    izinDosyasi(l => {
        const var_ = l.map(x => x.replace(/^!/, '').replace(/:\w+$/, ''));
        eklenen.push(...EK.filter(x => !var_.includes(x)).map(x => `${x}:ro`));
        return [...l, ...eklenen];
    });
    return eklenen;
}

export function flatpakKapat(eklenen) {
    if (eklenen?.length && GLib.file_test(IZIN, GLib.FileTest.EXISTS))
        izinDosyasi(l => l.filter(x => !eklenen.includes(x)));
}

// ac: tarayıcı sistem renklerini kullansın; açık olan tarayıcı değiştirilemez, kullanıcıya söylenir. sonuc(oldu)
export function tarayici(ac, sonuc) {
    const p = Gio.Subprocess.new([GLib.find_program_in_path('python3') ?? '/usr/bin/python3', '-I', GLib.build_filenamev([DIR, 'tarayici.py']),
        ac ? 'ac' : 'kapat', KAYIT], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    p.communicate_utf8_async(null, null, (o, r) => {
        let s = null;
        try {
            const [, cikti, hata] = o.communicate_utf8_finish(r);
            if (!o.get_successful())
                throw new Error(hata.trim().slice(-400));
            s = JSON.parse(cikti);
        } catch (e) {
            logError(e, 'Windows11: tarayıcı');
        }
        const oldu = !!s && !s.acik.length;
        if (oldu)
            confYaz({tarayici: ac});
        else
            Main.notify(cev('Tarayıcı renkleri değiştirilemedi'), s ? cev('Önce {0} uygulamasını kapat, sonra yeniden dene.', s.acik.join(', ')) : '');
        sonuc(oldu);
    });
}
