# @mock-interview/web

InterviewLab frontend built with Next.js App Router, React 19, TypeScript and
Tailwind CSS 4. It lives in the pnpm workspace alongside `apps/api` and
`packages/contracts`. Requires Node.js >=22.22.2 and pnpm 12.21.0.

## Chạy

Từ thư mục gốc:

```sh
pnpm install
pnpm --filter @mock-interview/web dev
```

Web chạy ở `http://127.0.0.1:5173`. Để chạy đồng thời FE và API, cấu hình
`apps/api/.env` theo `apps/api/.env.example`, sau đó chạy `pnpm dev`.

Next.js xử lý `/api/auth/*` bằng SDK Neon, chuyển tiếp các đường dẫn `/api/*` khác sang API. Mặc định đích là
`http://127.0.0.1:3000`; có thể đổi bằng `API_PROXY_ORIGIN`.

## Cấu trúc

```text
src/
  app/                 Next.js routes và layouts
  features/            UI, model, state và service theo nghiệp vụ
  shared/              design tokens, UI dùng chung, i18n và API client
  assets/              font cục bộ
e2e/                   Playwright critical flows
```

`src/shared/api/api-client.ts` gọi API và kiểm tra response bằng schema ở
`@mock-interview/contracts`. Trang đo C1 dùng chung API phiên. Phòng phỏng vấn vẫn dùng mock trong khi chờ tích hợp giao diện F3.

## API phòng phỏng vấn (F3)

Dùng [interview-api.ts](src/features/interview-session/services/interview-api.ts) sau khi khôi phục đăng nhập. Các hàm gọi API trả `InterviewState` từ contracts và nhận `AbortSignal` ở đối số cuối. Hủy yêu cầu khi rời phòng hoặc đổi phiên để tránh hiển thị phản hồi cũ.

- Khi người dùng bắt đầu, gọi `startInterview(id)` với UUID do F2 tạo. Khi mở lại URL, gọi `restoreInterview(id)`. Nếu chỉ cần đọc trạng thái, dùng `getInterview(id)`.
- Lấy câu hiện tại bằng `pendingTurn(state)`. Gửi `answerTurn(id, turn.id, text)` với ID của lượt đang soạn. Giữ bản nháp và khóa nút gửi trong khi chờ. Nếu mất kết nối hoặc gặp `409 SESSION_INVALID_STATE`, tải lại bằng `restoreInterview` trước khi quyết định gửi lại.
- Khi bắt đầu, khôi phục hoặc trả lời, nếu phiên đang chạy đã lưu câu cuối mà chưa có câu chờ, service gọi `next-question` tối đa một lần. Nếu vẫn thiếu câu, cho phép thử khôi phục lại.
- Giao diện tính giờ từ `state.endsAt`. Hết giờ, gửi một lần phần đang soạn nếu có nội dung và lượt chờ, tránh gửi trùng với thao tác thủ công. Khi trống, tải lại trạng thái sau thời gian gia hạn 30 giây. Chỉ gọi `finishInterview(id)` khi người dùng chủ động kết thúc vì thao tác này ghi `USER_STOPPED`.
- Xử lý lỗi HTTP theo `ApiError.status` và `ApiError.code`. Đọc trạng thái server sau mỗi thao tác, kể cả khi kết quả đã là `COMPLETING` hoặc `COMPLETED`.

## Kiểm tra

```sh
pnpm --filter @mock-interview/web typecheck
pnpm --filter @mock-interview/web lint
pnpm --filter @mock-interview/web test
pnpm --filter @mock-interview/web test:e2e
pnpm --filter @mock-interview/web build
```

Các lệnh workspace `pnpm build`, `pnpm lint`, `pnpm typecheck` và `pnpm test`
chạy trên tất cả package có khai báo script tương ứng.

## Mock và giới hạn hiện tại

- Đăng ký, đăng nhập, khôi phục phiên và đăng xuất dùng `@neon/auth@0.9.0`;
  cần cấu hình runtime trước khi dùng Neon thật. Không có fallback tài khoản demo.
- CV, câu hỏi phỏng vấn, transcript và báo cáo dùng mock; CV không gửi tới API.
- Nhận dạng giọng nói dùng Web Speech API do trình duyệt cung cấp. Ứng dụng
  không lưu bản ghi âm trên máy chủ; việc xử lý âm thanh có thể tùy thuộc dịch
  vụ nhận dạng của trình duyệt.
- API đã có hồ sơ, CV, JD và phiên phỏng vấn text nhưng web chưa nối. Cách gọi
  xem `docs/api-frontend-guide.md`.

## F1 #9: cấu hình và kiểm thử thật

SDK được xác minh từ [hướng dẫn Next.js chính thức](https://neon.com/docs/auth/quick-start/nextjs-api-only)
và [hướng dẫn JWT](https://neon.com/docs/auth/guides/plugins/jwt). Adapter giữ session
trong cookie do SDK quản lý; ứng dụng không ghi JWT/password vào localStorage.
`apiFetch` lấy token qua provider, bypass cả memory cache SDK và cookie cache server
khi gặp 401, chỉ gửi lại một lần. Public health check không cần token.

| Biến | Nơi dùng / nơi lấy | Tác động |
| --- | --- | --- |
| `NEON_AUTH_BASE_URL` | Web server; Auth URL của đúng branch `dev-thom`, Console → Settings → Better Auth → Project Info | URL cấu hình, không phải API key; không tự bật Auth |
| `NEON_AUTH_COOKIE_SECRET` | Web server; secret riêng tối thiểu 32 ký tự theo SDK | Cần tạo mới nếu chưa có; chỉ dùng ký cookie, không tạo credential Neon; được tạo ngẫu nhiên chỉ trong RAM cho phiên smoke test; đã hủy sau test |
| `NEON_AUTH_URL` | Fastify; cùng Auth URL/branch với web | API dùng JWKS để xác minh JWT; giữ cấu trúc backend hiện tại |
| `API_PROXY_ORIGIN` | Web server; địa chỉ Fastify local, mặc định `http://127.0.0.1:3000` | Không chứa credential |

Không đưa cookie secret vào biến `NEXT_PUBLIC_*`. Chỉ đề xuất truyền cấu hình cho
tiến trình thử nghiệm, không ghi `.env`, shell profile hay secret manager lâu dài.
Fastify còn yêu cầu các biến môi trường sẵn có của API (`docs/getting-started.md`);
không đọc credential hiện có. Smoke test JWT khởi chạy Fastify bằng cấu hình DB/storage giả trỏ local không hoạt động, chỉ gọi `/users/me`, không gọi healthz hoặc truy vấn DB.

Trước khi chạy thật cần duyệt riêng:

1. Xác nhận Auth URL đúng `dev-thom/neondb`, email/password đã bật và chính sách
   xác minh email. Nếu cần bật/chỉnh cấu hình Neon thì đó là thao tác ghi riêng,
   chưa được thực hiện. Không cần Neon management API key cho web đăng nhập.
2. Cho phép tạo cookie secret tạm và cung cấp cấu hình vào tiến trình local.
   Theo [trusted domains](https://neon.com/docs/auth/guides/configure-domains),
   `localhost` được cho phép mặc định; không suy ra `127.0.0.1` cũng được cho phép.
   Có thể dùng `http://localhost:5173`; thêm trusted origin khác là thay đổi cấu hình
   Neon cần duyệt. Kiểm tra cookie/HTTPS trong trình duyệt dùng để smoke test.
3. Duyệt email thử do người thử sở hữu và quyền ghi Auth trên branch chung:
   đăng ký tạo user/account/session ở `neon_auth`; đăng nhập, refresh phiên và
   đăng xuất có thể tạo/cập nhật/thu hồi session. Có thể gửi email xác minh.
   Không coi đọc session là bảo đảm không ghi dữ liệu Auth.
4. Chạy đăng ký → xác minh email nếu cần → đăng nhập → reload trang được bảo vệ
   → gọi `/api/v1/users/me` bằng JWT → đăng xuất → reload/direct protected URL.
   Kiểm tra sai mật khẩu, email trùng, phiên hết hạn, mất mạng và retry 401.
   Không tạo profile/CV hay gọi endpoint ghi nghiệp vụ. Xóa tài khoản thử là thao
   tác ghi riêng, chỉ được áp dụng cho tài khoản vừa tạo sau khi duyệt.

Các test Vitest dùng SDK mock hoặc SDK thật với HTTP bị mock hoàn toàn; không phải
live Neon evidence. E2E dùng HTTP fixture, không tài khoản demo trong code sản phẩm.
Không chạy migration, không tạo lại `user_profiles`/`cv_documents` đã có theo
metadata Console người dùng cung cấp, chỉ ghi dữ liệu Auth của một tài khoản thử mới trên `dev-thom` theo phê duyệt bổ sung; không ghi hồ sơ/CV.

### Dependency hồ sơ còn thiếu

Checkout chỉ có `GET /api/v1/users/me` trả claims `id/email/name/emailVerified`.
Contracts hiện chỉ có health/envelope/enums; không có contract trạng thái hồ sơ.
`/app/profile` là trang hiển thị tài khoản/cài đặt; setup wizard là cấu hình
phỏng vấn/CV, không phải form `full_name/target_role/experience_years`.
`PUT /users/me/profile` và `PROFILE_REQUIRED` mới là đề xuất trong tài liệu.
Việc bảng đã có trên Neon không đồng nghĩa endpoint hoặc form đã có trong repo.

Tiêu chí chuyển tới form khi thiếu hồ sơ còn bị chặn bởi contract phát hiện thiếu
hồ sơ và đường dẫn/form được thống nhất. F1 này không tự thêm API, shared contract,
schema, migration hoặc chức năng lưu hồ sơ. Không suy ra thiếu hồ sơ từ claim tên
rỗng, lỗi mạng hoặc 404 chung. Issue #9 chưa thể được đánh dấu hoàn tất.


### Evidence kiểm tra F1

- Offline: 78 test Vitest pass (11 file), typecheck và lint pass; production build
  chạy trên bản sao source không có `.env`, dùng dependency đã cài.
- Browser fixture: 5 E2E pass; SDK sản phẩm thật, HTTP Auth bị mock, không chứng minh
  dịch vụ Neon. Test SDK bổ sung cũng dùng HTTP mock hoàn toàn.
- HTTP local không fixture: `e2e/auth-proxy.spec.ts` pass; `/api/auth/get-session`
  vào route Next SDK và trả 503 khi chưa cấu hình. Lượt live đầu tìm ra lỗi rewrite
  array chạy trước dynamic route; đã đổi proxy Fastify sang `fallback` và retest.
- Live theo quyền người dùng cấp: dùng Auth URL người dùng xác nhận là `dev-thom/neondb`,
  web local riêng cổng 5180, API Fastify thật cổng 3180. Pass đăng ký địa chỉ `.invalid`,
  reload sau đăng ký, đăng xuất, reload/direct protected route bị chặn, đăng nhập
  lại và reload trang bảo vệ; JWT được API xác minh bằng JWKS/issuer/audience thật.
  Không thay cài đặt Neon, không migration, không truy vấn DB chung, không ghi
  `user_profiles` hoặc `cv_documents`. Cookie secret, password và JWT chỉ trong RAM,
  không ghi `.env`, log, trace hoặc storage state. Hai tiến trình live đã dừng;
  demo không credential ở cổng 5173 vẫn chạy.
- Cleanup: self-delete chính thức `POST /api/auth/delete-user` trả HTTP 404. Chưa
  xác định nguyên nhân dịch vụ từ response; không tự đổi security setting. Tài
  khoản test còn lại cần dọn qua Console hoặc cách chính thức được phép khác:
  `f1-9-mxw2p27p-31cfe379@example.invalid`. Chỉ xóa đúng tài khoản này; không đụng
  tài khoản khác. Mật khẩu ngẫu nhiên đã hủy, không được lưu để đăng nhập lại.
- Chưa kiểm thử live token hết hạn/401 retry; phần bounded retry được xác minh
  offline. Tiêu chí chuyển tới form thiếu hồ sơ còn dependency nêu trên.

Lệnh kiểm tra đã dùng (Node 24.24.0 và binary trong dependency hiện có):

```sh
# cwd: apps/web
node node_modules/vitest/vitest.mjs run
node ../../node_modules/eslint/bin/eslint.js . --max-warnings 0
# cwd: repo root
node node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit --incremental false
# cwd: apps/web; config tạm tắt webServer tự khởi chạy, dùng demo có sẵn
node node_modules/@playwright/test/cli.js test --config /tmp/f1-playwright.config.ts
# bản sao source sạch trong /tmp, không có .env, không dừng demo
next build --webpack
```

SDK được thêm bằng pnpm 11.25.0 có sẵn, không đổi pin pnpm 12.21.0 của repo,
không tải pnpm hay phần mềm khác. Lockfile có cập nhật peer context do SDK.
Chưa xác minh fresh install bằng pnpm 12; frozen/offline replay chỉ dùng cache sẵn có.


### Findings từ review bổ sung

Hai lỗi từ review đã được sửa và có test hồi quy offline:

Sau sửa P1/P2: 88 test Vitest (10 ca hồi quy mới), auth-flow E2E fixture,
frontend typecheck, lint và production build đều pass. Không chạy live hoặc tạo
thêm tài khoản Neon trong lần sửa hai lỗi này.

- Request được ràng buộc với revision của phiên bắt đầu. Response/token lookup cũ
  bị bỏ bằng AbortError sau khi phiên đổi; không retry body hoặc expire phiên mới.
  API binding cũng chặn request trong lúc đăng nhập/đăng xuất đang pending.
- Logout thất bại khi restore còn pending sẽ kết thúc loading và cho phép retry
  restore mới ngay. Promise restore thuộc revision cũ không chặn hoặc ghi đè
  restore mới, bất kể request cũ hoàn tất trước hay sau lỗi logout.

Frontend build cuối cùng (sau sửa rewrite), typecheck và lint đã pass. Typecheck
API/contracts được kiểm tra bổ sung nhưng chưa pass vì thiếu declarations của
`vitest@5.1.0` và `@fastify/type-provider-typebox` trong dependency local; cache
replay offline chưa khôi phục đủ các file này. Không tải thêm package để xử lý.
Không đánh dấu issue #9 hoàn tất khi dependency hồ sơ còn tồn tại.

### File thuộc diff F1

Hai thay đổi sẵn có ở welcome page và plan được giữ nguyên, không nằm trong danh
sách dưới đây. File env do người dùng cập nhật không được mở hoặc in nội dung.

- `apps/web/README.md`
- `apps/web/e2e/auth-fixture.ts`
- `apps/web/e2e/auth-flow.spec.ts`
- `apps/web/e2e/auth-proxy.spec.ts`
- `apps/web/e2e/critical-flow.spec.ts`
- `apps/web/next.config.ts`
- `apps/web/package.json`
- `apps/web/src/app/api/auth/[...path]/route.test.ts`
- `apps/web/src/app/api/auth/[...path]/route.ts`
- `apps/web/src/features/app-shell/components/app-shell.tsx`
- `apps/web/src/features/app-shell/components/auth-guard.tsx`
- `apps/web/src/features/app-shell/components/store-hydrator.tsx`
- `apps/web/src/features/auth/components/auth-form.test.tsx`
- `apps/web/src/features/auth/components/auth-form.tsx`
- `apps/web/src/features/auth/domain/auth-repository.ts`
- `apps/web/src/features/auth/model/auth-store.test.ts`
- `apps/web/src/features/auth/model/auth-store.ts`
- `apps/web/src/features/auth/services/mock-auth-repository.ts`
- `apps/web/src/features/auth/services/neon-auth-repository.test.ts`
- `apps/web/src/features/auth/services/neon-auth-repository.ts`
- `apps/web/src/features/auth/services/neon-auth-sdk.test.ts`
- `apps/web/src/features/auth/services/neon-auth-server.ts`
- `apps/web/src/features/profile/components/profile-page.tsx`
- `apps/web/src/shared/api/api-client.test.ts`
- `apps/web/src/shared/api/api-client.ts`
- `apps/web/src/shared/i18n/messages.ts`
- `apps/web/vitest.config.ts`
- `pnpm-lock.yaml`


## Bổ sung: khôi phục mật khẩu và Google

Theo yêu cầu mở rộng sau F1, đã thêm:

- `/forgot-password`: gọi `requestPasswordReset({ email, redirectTo })` của native
  Better Auth client trong `@neon/auth/next`; thông báo trung tính sau khi API
  chấp nhận, không khẳng định email/tài khoản có tồn tại.
- `/reset-password`: đọc token từ link email vào bộ nhớ component rồi xóa query
  khỏi thanh địa chỉ. Xác thực mật khẩu 8–128 ký tự, nhập lại trùng khớp; gọi
  `resetPassword({ token, newPassword })`, xử lý link thiếu/lỗi/hết hạn/đã dùng,
  sau thành công hiển thị link đăng nhập. Token/password không lưu localStorage
  hoặc Zustand. Không thay chính sách revoke-session của Neon.
- Nút Google trên login/register dùng `signIn.social`, callback cố định cùng
  origin tại `/auth/callback`, chỉ cho quay lại đường dẫn `/app`. SDK xử lý
  OAuth/verifier/cookie, store khôi phục phiên; hủy hoặc lỗi về login có thông báo.
- Tắt incoming request logging của Next dev để không ghi query token. Các route
  reset/callback/auth có no-store và no-referrer. Khi deploy, access logs của
  reverse proxy/hosting cũng cần redact query token; code này không đổi ingress.

Nguồn API: [Neon OAuth](https://neon.com/docs/auth/guides/setup-oauth),
[Neon password reset](https://neon.com/docs/auth/guides/password-reset),
[Better Auth email/password](https://better-auth.com/docs/authentication/email-password)
và typings/route map của SDK 0.9.0 đang cài. Không dùng Supabase adapter
`resetPasswordForEmail` mà tài liệu Neon hiện đánh dấu chưa hỗ trợ đầy đủ;
không cài thêm package hoặc copied UI package.

Xác minh bổ sung:

- 113 unit/component test offline pass; frontend typecheck/lint/build pass.
- E2E fixture pass luồng email auth hồi quy, request/reset/reused-link/login mới,
  Google redirect/verifier/callback/reload và lỗi/hủy OAuth. Các tài khoản,
  password và token trong fixture là dữ liệu giả, không ghi Neon.
- Live trên Auth URL dev-thom người dùng đã cung cấp: request-password-reset với
  địa chỉ `.invalid` không có người nhận trả 200; sign-in/social Google trả 200
  và URL redirect hợp lệ thuộc auth service. Không tạo user mới, không login
  tài khoản Google, không đổi password hoặc cài đặt provider. Các probe không
  lưu/in URL OAuth, state, cookie hay token.
- Chưa xác minh nhận email/reset password thật hoặc hoàn tất consent Google.
  Người dùng cần thử với inbox/tài khoản Google do mình kiểm soát. Dùng origin
  đã trusted (localhost được Neon cho phép mặc định); nếu dùng 127.0.0.1 cần
  đối chiếu trusted origin. Không tự thêm domain hoặc đổi security setting.
- Google shared keys của Neon chỉ dành cho đội phát triển/test. Production cần
  OAuth client riêng cấu hình trong Neon, redirect URI
  `{NEON_AUTH_BASE_URL}/callback/google`; không đưa Google client secret vào web.
  Việc tạo credential/cấu hình provider production chưa thực hiện.
