<div align="center">

<img src="readme/logo.png" width="112" alt="BantayAral logo">

# BantayAral

**DepEd-aligned na classroom assessment at student transparency system para sa mga paaralan sa Pilipinas.**<br>
Mag-manage ng grades at attendance, mag-print at mag-scan ng OMR exams, at bigyan ang students ng transparency portal.

[![I-download ang APK](https://img.shields.io/badge/I--download-APK-0E7C4A?style=for-the-badge&logo=android&logoColor=white)](../../releases/latest)
&nbsp;
![Android 8.0+](https://img.shields.io/badge/Android-8.0%2B-3DDC84?style=for-the-badge&logo=android&logoColor=white)
![Version](https://img.shields.io/badge/version-1.3.0-1F2937?style=for-the-badge)
![Offline](https://img.shields.io/badge/gumagana-offline-0E7C4A?style=for-the-badge)
![Free trial](https://img.shields.io/badge/FREE%20TRIAL-24%20oras-F5B400?style=for-the-badge)

<img src="readme/banner-bantayaral.svg" alt="BantayAral classroom assessment, OMR scanning, and grade transparency" width="100%">

</div>

---

## Bakit BantayAral?

Sa bawat quarter, daan-daang papel ang kailangang i-check, tapos kailangan pa ng **MPS**, **item analysis** at
**least mastered competencies** para sa report. Pinagsasama ng BantayAral ang classroom assessment, attendance, OMR exam scanning, at student grade transparency:

- 📷 **Hands-free scanning**: itutok lang ang camera sa papel. Kusa itong magche-check at lalabas agad ang score.
- 🇵🇭 **Pang-DepEd ang report**: MPS, mastery level, least mastered, difficulty (p), discrimination (D),
  Retain / Revise / Reject, at competencies (MELC).
- ✏️ **Marunong sa bura**: hindi binibilang ang binurang shade. Ang malabong sagot ay minamarkahang
  **"Titingnan"**; hindi ito hinuhulaan.
- 📴 **Offline-first**: pagkatapos mag-sign in gamit ang school account, nasa phone mo ang local records at puwedeng magpatuloy offline. Walang ads.
- 🔐 **Login Portal muna**: piliin ang Student o Faculty Portal; kusang niruruta ang Teacher, Co-User/OJT, Principal at Super Admin ayon sa role. Student ID o school email ang puwedeng gamitin ng students.
- 🏫 **School Portal**: gumagamit ng school-server login at role-scoped accounts. Server-backed ang attendance,
  account management, audit trail at Principal approval queue. Ang scorebook at computed grades ay preview pa rin
  at hindi opisyal na server-backed records.

---

## 🆕 Bago sa version 1.3

- 📒 **Class record na kusang napupuno pagkatapos mag-scan** (DepEd **DO 015, s. 2026**):
  - Sa bawat exam, piliin ang **Term** at kung saan ito sa grade: **Written/Oral Work**, **Performance Task**,
    **Summative Test 1**, **Summative Test 2** o **Term Exam**.
  - Ang score na hindi galing sa scan (performance task, recitation, essay) ay **ita-type na lang**.
  - Kusang kinukuwenta ang **PS, WS, Initial Grade at Term Grade** ayon sa DepEd weights (hal. 20/50/30;
    MAPEH, EPP/TLE 20/60/20) at ang **adjusted transmutation table** ng SY 2026–2027 (70 = 75), pati ang
    **Final Grade**.
  - Puwede ring walang transmutation (SY 2027–2028) o ang lumang **DO 8, s. 2015** (4 quarters).
  - May **Excel na class record**: isang sheet bawat term, Final Grade at ang ayos ng grade.
- ✦ **Custom answer sheet**: ikaw ang pipili ng ayos ng sheet sa paggawa ng exam:
  - **Choices**: **Tama/Mali** (T at F ang bilog), **A–C**, A–D, A–E o **A–F**;
  - **Hanggang 150 items** sa isang sheet (A–F: hanggang 120);
  - **Ilan bawat page**: 1 (buong page), 2 (kalahati) o 4 (¼ page);
  - **Laki ng bilog**: Maliit, Karaniwan o Malaki (nakasulat ang sukat sa mm);
  - **Columns**: Auto o ikaw ang pipili.

  Kita agad ang **itsura ng sheet** habang pumipili, at hindi mapipili ang ayos na hindi kasya. Ang custom sheet
  ng isang exam ay **para lang sa exam na iyon**: kapag ibang exam ang na-scan, sinasabi ng app, hindi nagkakamali
  ng basa.
- 🏫 **Pangalan ng school, subject at exam sa taas ng sheet**, sa lahat ng form (Print › "Nasa taas ng sheet").
  May bagong **Subject** sa exam; lumalabas din sa report card, test report at Excel.
- 📄 **Bagong Form 40 (2 bawat page)**: 40 items sa **kalahating papel**, 2 sheet sa isang page. **Buong laki ang
  mga bilog**, kaya madaling i-shade kahit ng mga bata sa elementary. Kusang pinipili kapag 31 hanggang 40 items
  ang exam.
- 📥 **Template ng Excel** para sa pag-upload: sa Class, template ng listahan ng students (**pangalan at Student
  ID o LRN**); sa Answer key, template na may **Item 1 hanggang N** ng exam. Sagutan sa Excel, tapos i-upload sa
  **Excel / CSV**.
- 🛠️ Ang bagong exam na 41–50 items ay **Form 50 na buong page** na ang kusang napipili (ang 4 bawat page ay
  pinipili na lang kung gusto).

<details>
<summary><b>Bago sa version 1.2</b></summary>
<br>

- 🧩 **Type ng test**: sa paggawa ng exam, ilagay kung ilang items ang **Multiple Choice**, **True or False** at
  **Matching** (hal. 20 + 10 + 10). Iisang answer sheet pa rin.
- ✅ **True or False sa answer key**: **T** at **F** na lang ang pipindutin sa mga T/F item (sa sheet: A = Tama,
  B = Mali).
- 📋 **T/F kahit halo sa key**: nababasa na ang key na may Multiple Choice at T/F sa iisang listahan (paste o
  Excel / CSV), at nilalaktawan na ang mga title gaya ng "Test II. True or False". Puwede ring i-paste ang key
  ng isang Test lang.
- 📊 **Score at MPS bawat Test**: sa Results, sa papel ng bawat student, sa item analysis, sa Excel (bagong sheet
  na "Type of Test") at sa PDF (report card at test report).
- 📄 **Form 50 (4 bawat page)**: **apat na 1–50 na sheet sa isang papel** (A4, Short o Long bond). Tipid sa
  papel at ink; gupitin lang sa linya.

</details>

<details>
<summary><b>Bago sa version 1.1</b></summary>
<br>

- 📄 **Form 30**: 30 items sa **kalahating papel**, 2 sheet bawat page.
- 🔢 **Eksaktong bilang ng items**: kung 60 items ang exam, **1–60 lang ang lalabas** sa sheet. Puwede ring
  i-type ang bilang sa Home bago pa gumawa ng exam.
- 📋 **I-paste ang answer key** mula sa Word, Excel o Messenger (ABCDA…, "1. A", BONUS). Kapag may mali,
  sinasabi kung aling item.
- 📊 **Excel / CSV**: kunin ang pangalan at LRN ng mga student mula sa SF1 o class record, pati ang answer key.
- 🪪 **Student ID** ng school (4–12 digits), bukod sa LRN.
- ✅ **Tama o Mali** na exam: i-paste ang "TFFT" o Tama / Mali (A = Tama, B = Mali).
- 🎁 **Bagong FREE TRIAL tuwing may bagong version**: may isa pang 24 oras ang mga tapos na ang trial.

</details>

---

## Mga feature

Kasama ang lahat ng ito sa app. Magagamit mo rin lahat habang FREE TRIAL.

### 📷 Pag-scan
- **Hands-free camera scan**: hindi na kailangang pumindot sa bawat papel. Ilapag ang susunod na papel at
  i-scan ulit.
- **Scan mula sa photos**: pumili ng hanggang 50 litrato nang sabay-sabay.
- **Student No. at Set** ay binabasa mula sa sheet, kaya alam agad kung kanino ang papel.
- Kapag na-scan ulit ang parehong student, papalitan ang luma (may babala kung iba ang sagot).
- Makikita ang **larawan ng bawat papel**. Puwedeng pindutin ang item para itama kung may maling basa.

### 🔑 Answer key
- I-tap ang sagot, o **i-scan ang isang sinagutang papel** bilang key.
- **I-paste ang key** mula sa Word, Excel o Messenger, o buksan ang **Excel / CSV** file. Puwede rin ang
  **Tama o Mali**, kahit halo sa Multiple Choice.
- **Type ng test**: hatiin ang exam sa Multiple Choice, True or False at Matching. May T / F na button ang mga
  True or False na item.
- **Multiple correct answers** (hal. "B o C"), **bonus** na item, at **puntos kada item** (puwedeng 2 o 3 puntos
  ang mahihirap na tanong).
- **Sets A–D** para sa iba-ibang version ng test.
- Kapag inayos mo ang key, **kusang magre-regrade** ang lahat ng papel.

### 📊 Item analysis at MPS
- **MPS** (Mean Percentage Score) at **mastery level** ayon sa DepEd scale.
- Mean, standard deviation, highest / lowest, ilan ang pumasa.
- Bawat item: % tama, **difficulty (p)**, **discrimination (D)** gamit ang upper / lower 27%, at
  **Retain / Revise / Reject**.
- Bilang ng pumili sa bawat choice (distractor analysis) at listahan ng **least mastered** na items.
- **Score, MPS at mastery bawat Test** (Multiple Choice, True or False, Matching).
- **Competencies (MELC)**: itali ang mga item sa competency para makita kung alin ang pinakamahina at
  **sino ang kailangan ng remediation**.

### 📒 Class record (1.3)
- Ang score ng bawat na-scan na exam ay **kusang pumapasok** sa class record ng class at subject.
- **Written/Oral Works, Performance Tasks at Examinations** (Summative Test 1 at 2, Term Exam), may sariling
  score para sa mga hindi naka-scan.
- **Term Grade at Final Grade** ayon sa DepEd (DO 015, s. 2026; puwede rin ang DO 8, s. 2015), at **Excel** na
  class record.

### 🖨️ Answer sheets
- **Form 20, Form 30 at Form 40** (kalahating papel, 2 bawat page), **Form 50 (4 bawat page)**, **Form 50** at
  **Form 100**, A–D o A–E, sa **Short, A4 o Long** bond paper.
- **Custom sheet** (1.3): Tama/Mali hanggang A–F, hanggang 150 items, 1, 2 o 4 bawat page, maliit hanggang malaking
  bilog, columns na gusto mo.
- **Pangalan ng school, subject at exam** sa taas ng bawat sheet.
- **Eksaktong bilang ng items**: kung ilan ang items ng exam, iyon lang ang naka-print (hal. 60 items = 1–60).
- **Naka-print na pangalan**: isang sheet bawat student, at naka-shade na ang Student No.
- Puwedeng i-photocopy. Lapis o ballpen.

### 📄 Reports at export
- **Report card PDF** ng bawat student: score, competencies at bawat sagot. Puwedeng i-print o ipadala sa magulang.
- **Test report PDF** para sa school head: summary, MPS, competencies, scores, item analysis at remediation
  list, may "Prepared by" at "Noted by".
- **Excel (.xlsx)**: Scores, Answers, Item Analysis, Competencies at Summary.
- Kapag may **Type ng test** ang exam: may score bawat Test sa report card, sa test report at sa Excel (pati
  ang sheet na "Type of Test").

### 👩‍🏫 Classes at iba pa
- Classes at student list. **I-paste ang listahan** ng pangalan o **buksan ang Excel / CSV** file (SF1, class
  record). Puwedeng may **LRN** o **student ID** ng school.
- **PIN lock** para hindi makita ng iba ang scores (may recovery code kung makalimutan).
- **Backup at restore** ng lahat ng data, kasama ang mga larawan ng papel.
- **Auto-update**: sasabihan ka ng app kapag may bagong version.

---

## Ang answer sheet

Sariling disenyo ng BantayAral ang answer sheet, ginawa para mabasa nang tama kahit sa camera ng phone:

- **4 na kuwadradong marker** sa mga sulok para mahanap ang papel kahit nakatagilid o baligtad.
- **Marker sa gilid** para maitama kahit nakakurba, natupi o na-photocopy ang papel.
- **Student No.** (00–99) at **Set** (A–D) na sine-shade ng student.
- **Form 20**, **Form 30** at **Form 40** (kalahating papel, 2 bawat page), **Form 50 (4 bawat page)**, **Form 50** at
  **Form 100**.
- A–D o A–E na choices; Short, A4 o Long bond paper.

I-print mula sa app: **Print sheets**, pumili ng form at papel, tapos **I-print**, ipadala, o i-save bilang PDF.

### Form 30 (kalahating papel)

- 30 items sa **kalahating papel**: 2 sheet sa isang page, kaya kalahati lang ng papel at ink ang gamit.
- Gupitin sa **putol-putol na linya** bago ipamigay. Nababasa rin kahit hindi pa nagugupit.
- Kusang pinipili ng app kapag 21 hanggang 30 items ang exam.

### Bago sa 1.3: Custom sheet

- Sa **New exam / Edit exam**: piliin ang choices (**Tama/Mali**, A–C hanggang **A–F**), hanggang **150 items**,
  **ilan bawat page** (1, 2 o 4), **laki ng bilog** at **columns**. Kita agad ang itsura.
- May **pangalan ng school, subject at exam** sa taas.
- Ang custom sheet ay para lang sa exam nito: kapag ibang exam ang na-scan, sinasabi ng app.
- Kailangan ang BantayAral 1.3 o mas bago para mabasa ito.

### Bago sa 1.3: Form 40 (2 bawat page)

- 40 items sa **kalahating papel**: 2 sheet sa isang page, 4 na column (1–10, 11–20, 21–30, 31–40).
- **Buong laki ang bilog** (kasinlaki ng Form 50 na buong page), kaya bagay sa elementary.
- Kusang pinipili ng app kapag 31 hanggang 40 items ang exam. Kailangan ang BantayAral 1.3 o mas bago para mabasa ito.

### Form 50 (4 bawat page)

- **Apat na 1–50 na sheet sa isang papel**: isang kapat lang ng papel at ink ang gamit ng bawat student.
- Gupitin sa **putol-putol na linya**, tapos i-scan ang bawat sheet. **Ilapit nang kaunti ang camera** dahil
  mas maliit ang mga bilog.
- Piliin sa **Print sheets** › "50 items (4 bawat page)", o sa **Edit exam** › Answer sheet. Puwede rin sa exam
  na mas kaunti sa 50 items.
- Kailangan ang BantayAral 1.2 o mas bago para mabasa ito.

---

## Paano mag-install

1. I-download ang **BantayAral APK** sa [**Releases**](../../releases/latest).
2. Buksan ang na-download na file. Kung may babala, piliin ang **"Allow from this source"** o **"Install anyway"**.
3. Buksan ang BantayAral at pindutin ang **"Simulan ang 24-oras na FREE TRIAL"** (kailangan ng internet dito).
4. Gumawa ng class, exam at answer key, i-print ang sheet, at mag-scan na!

**May BantayAral ka na?** I-download lang ang bagong APK at i-install sa ibabaw. Hindi mabubura ang classes,
exams at scores. Kung naka-trial o lifetime ka, kusa ring aalok ng update ang app (o sa Settings › About).
Paalala: ang backup na ginawa sa 1.2 ay mare-restore lang sa 1.2 o mas bago.

**Kailangan:** Android 8.0 o mas bago, at phone na may camera (mas maganda kung may autofocus).

---

## FREE TRIAL at lifetime license

| | FREE TRIAL | Lifetime license |
|---|:---:|:---:|
| Lahat ng feature | ✅ | ✅ |
| Gaano katagal | 24 oras | **Habang-buhay** |
| Classes | 2 | Walang limit |
| Exams | 3 | Walang limit |
| Na-scan na papel | 60 | **Walang limit** |
| "FREE TRIAL" sa app at sa naka-print na sheet | Mayroon | Wala |

- Isang trial bawat phone. **Tuwing may bagong version** ng BantayAral, may isa pang 24 oras ang mga tapos na
  ang trial para masubukan ang mga bago.
- Pagkatapos ng trial, ipapakita ng app kung paano bumili. **Isang bayad lang**, walang buwanan o taunan.
- Ang license ay para sa **isang phone**. Mananatili ang data mo mula sa trial.

---

## Mga tip sa pag-scan

- I-print sa **100% / "Actual size"**. Huwag "Fit to page".
- Punuin ang bilog. **Burahin nang malinis** kapag nagpalit ng sagot.
- Ilapag ang papel sa **patag na mesa**, sa maliwanag na lugar, at iwasan ang anino ng phone.
- Dapat kita ang **apat na sulok** ng sheet sa camera.
- Sa **Form 50 (4 bawat page)**: gupitin muna, at ilapit nang kaunti ang camera.
- Kapag may **"Titingnan"**, buksan ang papel at i-tap ang tamang sagot.

---

## Privacy

- Sa **Local Device mode**, sa phone mo nakaimbak bilang default ang classes, pangalan, scores at larawan ng papel.
- Kailangan ng umiiral na school account para makapasok sa Login Portal. Ang Technical/System Admin lang ang gumagawa ng accounts at roles; walang public registration.
- Pumili ng **Student Portal** gamit ang Student ID o school email, o **Faculty Portal** para sa Teacher, Co-User/OJT, Principal at Super Admin. Kusang ginagamit ng system ang role na nakatalaga sa account.
- Kapag pinili mo ang **Google Drive**, encrypted backup snapshot lang ang ina-upload sa `BantayAral_Data`.
- Kapag pinili ng school ang **School Server**, ang naka-configure na school data ang sini-sync sa lokal na server ayon sa role at class scope.
- Ginagamit din ang internet para sa **license** at **updates**.
- Ang sign-in token ay nasa memory lang ng active tab; mag-sign in ulit pagkatapos mag-refresh o kapag nag-expire ang session. Walang ads o third-party ad tracking.
- Gumamit ng **encrypted Backup** sa Settings para may kopya ka ng data.

---

## Local-first storage at school server

Ang app ay gumagamit ng IndexedDB sa device bilang pangunahing kopya, kaya puwedeng magpatuloy offline pagkatapos mag-sign in. Sa Login Portal › **Other Services**, ilagay ang HTTPS School Server URL na ibinigay ng school IT admin. Pagkatapos mag-sign in, piliin sa **Settings › Storage & Sync** ang Local Device, Google Drive, o School Server. Ang lumang browser data ay inililipat sa local database sa unang pagbukas.

### Self-host na school server

Kailangan ng Docker at Docker Compose. Kopyahin ang `.env.example` bilang `.env`, palitan ang mga sample value ng malalakas at natatanging password/secret, pagkatapos ay patakbuhin:

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

Ang app container ay nakatali sa `127.0.0.1:8080` para ma-front-an ng TLS-terminating reverse proxy; users ay dapat magbukas ng **HTTPS URL** ng proxy at ilagay iyon sa **School Server URL** sa Settings. Ang Nginx config ay nagre-redirect ng non-HTTPS traffic at naglalagay ng HSTS; tiyaking ang trusted proxy lang ang makakapagpadala ng `X-Forwarded-Proto` dahil isang proxy hop ang pinagkakatiwalaan ng API. Sa Vercel, awtomatikong ina-upgrade ng platform ang HTTP sa HTTPS at naglalagay ang app config ng HSTS/security headers. Ang unang Super Admin account ay ginagawa mula sa `BOOTSTRAP_ADMIN_EMAIL` at `BOOTSTRAP_ADMIN_PASSWORD`. Palitan ang bootstrap credentials pagkatapos ng unang login.

Ang sync API gumagamit ng PostgreSQL, bcrypt password hashes, server-validated JWT role, class-scoped records, archival sa halip na hard delete, at immutable audit log. **Super Admin lang** ang puwedeng gumawa/mag-archive/mag-reactivate ng accounts, magtalaga ng roles, at mag-reset ng password sa `POST /api/admin/users` at kaugnay na admin endpoints. Bawat bootstrap, bagong account, at reset na password ay dapat may hindi bababa sa 8 character, uppercase at lowercase na letra, numero at special character, at hindi lalampas sa 72 UTF-8 bytes. Kailangan ang `classIds`, `studentId` para sa student, at `supervisorUserId` para sa co-user. Ang academic edits na nangangailangan ng review ay mananatiling proposal hanggang aprubahan o tanggihan ng Principal na hindi siyang nag-submit; kailangang maglagay ng dahilan sa rejection. Sinusuri rin ng server ang HMAC-SHA256 ng critical records, versions, proposals at audit entries.

May **Forgot password?** flow na nagpapadala ng single-use reset link na mag-e-expire pagkalipas ng 30 minuto; hindi ipinapadala ang password mismo. Para paganahin, itakda sa server-only `.env` ang `PASSWORD_RESET_ORIGIN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, at `SMTP_FROM`. Gumamit ng HTTPS sa production at huwag ilagay ang mail credentials sa `VITE_*` variables.

Magtakda ng hiwalay na `HMAC_SECRET` na hindi bababa sa 32 characters at naiiba sa `JWT_SECRET`. Panatilihin itong lihim at stable; kapag binago, hindi na mabe-verify ang dating HMAC signatures. Gumamit ng HTTPS, maayos na TLS certificates, ligtas na PostgreSQL backups, monitoring at load tests bago production. Ito ay deployment foundation; 10,000+ concurrent-client capacity ay **hindi pa load-tested**. Ang scorebook/computed grades ay preview pa rin at hindi opisyal na server-backed records. Sinisiguro ng API ang mga server records nito, ngunit hindi nito pinatutunayan ang anumang lokal na demo data.

May IP- at account-based login throttling at per-IP/per-user sync limits. Para sa public sign-in, puwedeng i-enable ang Cloudflare Turnstile sa pamamagitan ng public build variable na `VITE_TURNSTILE_SITE_KEY` at server-only `TURNSTILE_SECRET_KEY`; kailangan ang pares. Huwag kailanman ilagay ang server secret, database password, JWT secret o HMAC secret sa `VITE_*` variable o browser code. Itakda ang public `PUBLIC_SITE_URL` bago gumawa ng Docker release para makabuo ng sitemap para sa tamang HTTPS origin; sa Vercel ginagamit ang deployment URL kapag wala ito.

Opsyonal ang profile-photo storage: itakda ang `SUPABASE_URL` at server-only `SUPABASE_SERVICE_ROLE_KEY`, at gumawa ng **private** `user-avatars` bucket sa Supabase Storage. Versioned ang mga WebP photo upang hindi mapatungan ang dating upload; ang signed image link ay panandalian at ibinibigay lang matapos suriin ang account at class scope. Kasalukuyang hindi kasama ang mga avatar sa encrypted local/Google Drive backup at hindi naka-cache bilang IndexedDB blobs; kailangan ng koneksyon sa School Server para kunin ang larawan.

May in-app **Privacy Policy**, **Terms of Use**, at **Storage & Session Notice**. Template lang ang policy; kailangang magtakda ang bawat paaralan bilang data controller ng sarili nitong lawful basis, privacy notice, retention schedule, at Data Protection Officer/contact ayon sa RA 10173. Walang session cookie ang BantayAral School Portal: ang JWT at Google token ay nasa memory lang ng active tab. May `robots.txt` at build-generated `sitemap.xml`; client-side portal state ay hindi hiwalay na URL route at dapat pa ring protektahan sa pamamagitan ng server-side authorization.

### Google Drive setup

Gumawa ng Google OAuth Web client ID na may pinapayagang app origin at ilagay ito sa Settings. Pinapahintulutan lang ang `drive.file`. Gumamit ng passphrase na hindi bababa sa 12 characters; hindi ito ipinapadala sa Google. Panatilihin ang passphrase para ma-decrypt ang snapshots sa ibang device.

---

## FAQ

<details>
<summary><b>Kailangan ba ng internet?</b></summary>
<br>
Kailangan ng internet sa trial/license, updates at kapag nagsi-sync sa Google Drive o School Server. Gumagana
ang pag-scan, results at reports offline; mananatili sa device ang mga pagbabago hanggang makakonekta ulit.
</details>

<details>
<summary><b>Paano kung 60 items (o ibang bilang) ang exam?</b></summary>
<br>
Gumawa ng exam na 60 items. Sa Print, naka-on ang "60 items lang ang nasa sheet", kaya 1–60 lang ang lalabas
na bubbles. Puwede rin sa Home › Print sheets › "Ilang items ang exam?". Kailangan ang version 1.1.
</details>

<details>
<summary><b>Puwede ba ang Multiple Choice, True or False at Matching sa iisang exam?</b></summary>
<br>
Oo. Sa New exam o Edit exam, i-on ang "Type ng test" at ilagay kung ilang items ang bawat Test (hal. 20 + 10 + 10).
Sa sheet, A = Tama at B = Mali ang True or False. Gamitin ang A–E na sheet kung 5 ang pagpipilian sa Matching.
May score at MPS bawat Test sa Results, Excel at PDF. Kailangan ang version 1.2.
</details>

<details>
<summary><b>Paano makatipid sa papel?</b></summary>
<br>
Gamitin ang <b>Form 50 (4 bawat page)</b>: apat na sheet sa isang papel, hanggang 50 items. Para sa 40 items pababa,
puwede rin ang Form 20, Form 30 o Form 40 (2 bawat page, buong laki ang bilog). Kailangan ang version 1.2 para sa
Form 50 (4 bawat page) at 1.3 para sa Form 40.
</details>

<details>
<summary><b>Puwede bang i-photocopy ang answer sheet?</b></summary>
<br>
Oo. Basta malinaw ang kopya at kita ang apat na marker sa sulok. Puwede ring Short, A4 o Long bond.
</details>

<details>
<summary><b>Paano kung mali pala ang answer key?</b></summary>
<br>
Ayusin lang ang key. Kusang magre-regrade ang lahat ng na-scan na papel; hindi na kailangang mag-scan ulit.
</details>

<details>
<summary><b>Paano kung mali ang basa sa isang sagot?</b></summary>
<br>
Buksan ang papel sa Results at i-tap ang item para itama. Makikita mo rin ang larawan ng mismong papel.
</details>

<details>
<summary><b>Puwede ba sa iPhone?</b></summary>
<br>
Android lang muna sa ngayon (Android 8.0 o mas bago).
</details>

<details>
<summary><b>Puwede bang gamitin ng ibang teacher ang license ko?</b></summary>
<br>
Hindi. Ang license ay para sa isang phone. Bawat teacher ay puwedeng mag-FREE TRIAL muna sa sarili niyang phone.
</details>

<details>
<summary><b>Paano kung magpalit o masira ang phone ko?</b></summary>
<br>
Para sa isang phone lang ang license, kaya kailangang mag-avail ulit para sa bagong phone. Ginawa namin ito para
hindi maipasa o magamit ng iba ang license, at para manatiling mababa at isang bayad lang ang presyo. Hindi
mawawala ang data mo: i-Backup sa Settings at i-Restore sa bagong phone. Mainam na mag-Backup paminsan-minsan.
</details>

---

<div align="center">

[![BantayAral](https://github.com/greedex15/BantayAral/raw/main/readme/logo.png)](https://github.com/greedex15/BantayAral/blob/main/readme/logo.png)

**BantayAral** · Created by **Jester**<br>

<sub>© 2026 Student Web Solutions. All rights reserved.</sub>

</div>
