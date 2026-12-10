# FAZ 3 (1. parça): Taksit yönetimi

Bu zip'in `src` ve `app` klasörlerini proje köküne kopyalayın (önceki dosyaların üzerine yazar).

    npm.cmd test
    npx.cmd expo start -c

Kullanım:
- İşlemler > Yeni işlem: tür Gider seçin, taksit sayısını girin (1 = tek seferlik). 2 veya daha büyük girerseniz her ay için ayrı gider kaydı oluşur.
- Hesaplar > Taksitler: 12 aylık ödeme takvimi, plan bazında geçen/kalan taksit. Planı uzun basarak silebilirsiniz.

Kurallar:
- Taksitler oluşturulduğu gün hesap bakiyesine yansır. Banka hesabında bu, kalan taksitlerin toplamı kadar düşüş demektir.
- Kart toplam borcu kalan tüm taksitleri içerir; son ekstre borcu yalnızca kesim tarihine kadar olan taksitleri içerir.
- Tek bir taksit düzenlenemez veya silinemez; plan bazında işlem yapılır.
