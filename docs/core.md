# Core Modülü

Crypto Highway uygulamasının temel altyapısını sağlar. Ortak konfigürasyonlar, orta katman (middleware), REST yanıt modelleri, tipler ve servisleri içerir. Bu modül, özellik (feature) modüllerinden bağımsız ve yeniden kullanılabilir olacak şekilde tasarlanmıştır.

## Dizim

- `config/`: Ortam, veritabanı, günlükleme, Redis, Firebase, Swagger, e-posta vb. altyapılar
- `middlewares/`: Kimlik doğrulama, yetkilendirme, doğrulama ve loglama
- `rest/`: Tutarlı API yanıt modelleri ve builder
- `types/`: Ortak tipler (HttpError, AuthRequest, Zod istek şemaları)
- `services/`: Permission kontrolü, Redis önbellek, iş kuralları

---

## config/

- `context.ts`: AsyncLocalStorage ile istek başına `SecurityContext` (userId, roles, permissions) saklar. `setSecureContext` ve `getSecureContext` yardımcıları ile erişilir. Auth middleware’i burayı besler, permission kontrolleri buradan okur.
- `db.ts`: Uygulama geneli tekil `PrismaClient` instance’ı.
- `env.ts`: `NODE_ENV`e göre `.env.{env}` dosyasını yükler ve loglar.
- `eventBus.ts`: Modüller arası loosely-coupled iletişim için basit `EventEmitter`.
- `firebase.ts`: Firebase Admin SDK başlatma ve paylaşılmış instance. Token doğrulama vb. işlemler için kullanılır.
- `logger.ts`: Winston tabanlı logger. Konsol ve günlük rotasyonu olan dosya çıktıları sağlar.
- `redis.ts`: Paylaşılan Redis istemcisi ve `initRedis()` başlatma yordamı.
- `swagger.ts`: OpenAPI (Swagger) konfigürasyonu ve `/api-docs` kurulumu.
- `transporter.ts`: SMTP e-posta gönderimi için Nodemailer transporter.

## middlewares/

- `auth.ts`:
  - `authenticator`: Firebase ID token’ı doğrular, `SecurityContext` kurar.
- `permission.ts`:
  - `requirePermission(permission, allowRoles?)`: İznin ve/veya rollerin kontrolünü yapar, 403 döndürür.
- `validator.ts`:
  - `validator(schema)`: Zod şeması ile istek doğrular, hata durumunda 400 döndürür.
- `logger.ts`: HTTP istek/yanıt loglarını ve süreyi kaydeder.
- `error.ts`: Global hata yakalayıcı; `HttpError` değilse 500’a terfi ettirir ve tutarlı JSON üretir.

## rest/

- `result.ts`: Koleksiyon döndüren işlemler için sözleşmeler (`Result`, `ListResult`, `PageResult`, `CursorResult`).
- `responseModel.ts`: `ResponseModelBuilder` ile includes mekanizması ve tutarlı yanıt yapıları (single, list, page, cursor).

Kullanım örneği (controller içinde):

```ts
const builder = new ResponseModelBuilder({
  game: async item => gameService.getById(item.gameId),
});
const model = await builder.toModel(entity, req);
return res.json(model);
```

## types/

- `error.ts`: `HttpError` — statusCode ve opsiyonel `details` taşıyan hata tipi.
- `request.ts`: `AuthRequest` — Firebase kimliği doğrulanmış isteği temsil eder.
- `schema.ts`: Zod tabanlı ortak istek şemaları: `idParamSchema`, `requestSchema`, `listItemRequestSchema`.

## services/

- `permission.service.ts`: `checkPermission(permission, allowRoles?)` — SUPER_ADMIN kuralı, rol baypası, izin kontrolü.
- `redis.service.ts`: Basit JSON önbellekleme: `setCache`, `getCache`, `delCache`.
- `rules.service.ts`: İş kuralları kayıt/çalıştırma: `rulesService.register(key, rules)`, `rulesService.runRules(key, ctx)`.

---

## Entegrasyon Akışı (Özet)

1. İstek gelir → `logger` middleware süreyi ve IP’yi kaydeder.
2. `authenticator` token’ı doğrular → `SecurityContext` kurulur.
3. Route bazında `validator` ile istek doğrulanır.
4. Gerekirse `requirePermission` ile erişim yetkisi kontrol edilir.
5. Controller servisleri çağırır, `ResponseModelBuilder` ile yanıt modelini oluşturur.
6. Hata oluşursa `error` middleware’i yakalar ve `HttpError` formatında cevap döner.

## Yeni Başlayanlar İçin İpuçları

- Yeni bir feature eklerken `core`’u değiştirmeden kullanmayı hedefleyin. İhtiyaç olduğunda yeni include fetcher’ları controller içinde `ResponseModelBuilder`’a geçin.
- Yetkilendirme kontrolleri için `requirePermission` kullanın; karmaşık kurallar gerekiyorsa `rulesService` ile iş kuralları tanımlayın.
- Ortam değişkenlerinizi `.env.{NODE_ENV}` dosyalarına koyun ve `env.ts` otomatik yükleme yapacaktır.
