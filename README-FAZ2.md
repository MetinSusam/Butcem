# FAZ 2: Hesaplar, kredi kartları, borç ve alacak

Bu zip'in `src` ve `app` klasörlerini proje köküne kopyalayın. Önceki dosyaların üzerine yazar.

    npm.cmd test
    npx.cmd expo start -c

Veritabanı şeması 2. sürüme yükselir (credit_cards, debts, debt_payments tabloları). Mevcut veriler korunur.

Kurallar:
- Borç ödemesi (verilen ödeme) seçilen hesabın bakiyesini düşürür, gider olarak sayılmaz.
- Alacak tahsilatı hesabı artırır, gelir olarak sayılmaz.
- Net varlık = hesap bakiyeleri + kalan alacak - kalan borç.
- Kredi kartı toplam borcu hesap bakiyesinin eksi kısmıdır. Son ekstre borcu, son kesim tarihindeki borçtur ve son ödeme gününde ödenir.
- Taksit yönetimi FAZ 3'te eklenecek.
