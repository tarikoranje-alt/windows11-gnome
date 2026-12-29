# GNOME için Windows 11 görünümü

*[English](README.md)*

Bütün masaüstünü Windows 11'e benzeten bir GNOME eklentisi. Seçilecek bir şey yok: kurunca masaüstü Windows 11 olur, kapatınca her şey eski haline döner.

![Başlat menüsü](ekran/baslat.jpg)

Bu resmi olmayan bir hayran projesidir, Microsoft ile hiçbir bağı yoktur. Duvar kağıdı, simgeler ve imleçler bu proje için çizildi, Windows'tan kopyalanan bir şey yoktur. Yazı tipi, Microsoft'un açık lisansla yayınladığı Selawik'tir.

## Neler değişiyor

- **Görev çubuğu**: ortalanmış uygulamalar, pencere önizlemeleri, arama kutusu, görev görünümü, sistem tepsisi, saat ve bildirim merkezi
- **Başlat menüsü**: arama, sabitlenmiş uygulamalar, tüm uygulamalar, son dosyalar, güç düğmesi
- Windows 11 düzeninde **Hızlı Ayarlar, takvim ve widget panosu**
- **Masaüstü simgeleri**: açma, taşıma, toplu seçme, yeniden adlandırma, silme, sağ tık menüsü
- **Pencere yerleştirme**: pencereyi üst kenara sürükleyince ya da `Super + Z` ile düzenler
- GNOME'un genel bakışı yerine **Görev Görünümü**, üç parmakla kaydırınca da
- **Sistem uygulamaları**: Ayarlar, Dosyalar, Metin Düzenleyici, Hesap Makinesi ve Terminal Windows'taki karşılıklarına benzer
- **Kilit ekranı, duvar kağıdı, simgeler, imleç ve yazı tipi**

Açık ve koyu görünüm Hızlı Ayarlar'daki Koyu Biçem düğmesini izler. Kendi duvar kağıdını seçersen o kalır.

| | |
|---|---|
| ![Dosya Gezgini](ekran/dosya.jpg) | ![Ayarlar](ekran/ayar.jpg) |
| ![Hızlı Ayarlar](ekran/hizli.jpg) | ![Görev Görünümü](ekran/gorev.jpg) |

## Kurulum

Gerekenler: GNOME 50, Python 3 ve `glib-compile-schemas` (glib2 geliştirme araçları).

```
./install.sh
```

İlk kurulumdan sonra oturumu bir kez kapatıp aç. Sonraki güncellemeler oturum kapatmadan geçer.

Kaldırıp eski ayarlara dönmek için:

```
./kaldir.sh
```

## Bilmekte yarar var

- Uygulama düzenleri yalnızca tanınan sürümlerin arayüz dosyalarını değiştirir. Bir uygulama güncellenip dosyası değişirse o uygulama kendi düzeninde, Windows 11 renkleriyle açılır.
- Fedora ve GNOME 50 üzerinde yapıldı ve denendi.

## Dosyalar

- `extension/`: yükleyici, yeni sürüme oturum kapatmadan geçer
- `core/core.js`: görünümü açar kapatır, asıl ayarları saklar
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`, `pano.js`: görev çubuğu ve Başlat, paneller, masaüstü, Görev Görünümü, widget'lar
- `core/win-uyg.py`: sistem uygulamalarını düzenler
- `tools/`: duvar kağıdını, simgeleri ve biçimleri üreten betikler

Yazı tipi Selawik'tir (© Microsoft, SIL Open Font License 1.1, `core/yazi/LISANS.txt`).
