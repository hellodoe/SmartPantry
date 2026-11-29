# Smart Pantry --- Product Requirements Document (PRD)

**Versiune:** 1.0\
**Data:** 28 noiembrie 2026\
**Status:** Draft pentru validare și MVP\
**Piață inițială:** România

## 1. Viziunea produsului

Smart Pantry este un asistent digital care ajută gospodăriile să
economisească bani la cumpărăturile alimentare prin folosirea mai
eficientă a produselor pe care le au deja.

**Poziționare:** nu este doar un inventar de alimente; este un asistent
pentru optimizarea bugetului alimentar.

**Mesaj principal:** „Cheltuiește mai puțin pe cumpărături. Aruncă mai
puțină mâncare."

## 2. Context și problemă

Utilizatorii nu au o imagine actualizată asupra alimentelor din casă.
Cumpără produse duplicate, uită ce trebuie consumat și planifică mesele
fără să țină cont de stocul existent. Listele de cumpărături,
aplicațiile de rețete și notițele sunt fragmentate.

Problema centrală: **gospodăria nu poate transforma rapid ceea ce are
deja în decizii mai bune despre ce gătește și ce cumpără.**

## 3. Obiective și non-obiective

### Obiective MVP

-   reducerea efortului de a înregistra alimente;
-   vizibilitate asupra produselor și termenelor;
-   recomandarea următoarei acțiuni utile: consumă, planifică sau
    cumpără;
-   generarea unei liste de cumpărături ținând cont de inventar;
-   demonstrarea valorii în prima sesiune;
-   validarea utilizării săptămânale și a disponibilității de plată.

### Non-obiective MVP

-   calcularea exactă a valorii nutriționale;
-   recomandări medicale sau dietetice;
-   integrare live cu toate supermarketurile;
-   prețuri live și comparații universale între magazine;
-   inventar automat perfect;
-   aplicații native separate;
-   rețea socială sau marketplace de rețete.

## 4. Public țintă și personas

### Persona A --- Managerul cumpărăturilor familiei

Face cumpărăturile principale, urmărește cheltuielile și vrea să evite
risipa. Are nevoie de o listă clară și de o vedere rapidă asupra
frigiderului și cămării.

### Persona B --- Cuplu ocupat

Planifică mesele în grabă, cumpără de mai multe ori pe săptămână și uită
ce există deja acasă. Are nevoie de sugestii rapide, nu de configurare
complexă.

### Persona C --- Persoană care locuiește singură

Vrea să cumpere cantități potrivite și să consume produsele înainte să
expire. Are nevoie de porții flexibile și de reducerea cumpărăturilor
impulsive.

## 5. Jobs to Be Done

-   Când mă pregătesc să fac cumpărături, vreau să văd ce am deja, ca să
    nu cumpăr din nou aceleași produse.
-   Când nu știu ce să gătesc, vreau sugestii bazate pe ingredientele
    existente, ca să folosesc ce am și să cheltuiesc mai puțin.
-   Când un produs se apropie de expirare, vreau să fiu atenționat și să
    primesc o idee de folosire.
-   Când planific mesele săptămânii, vreau ca lista de cumpărături să
    țină cont de stoc.
-   Când cumpăr alimente, vreau să pot adăuga produsele fără să introduc
    manual fiecare articol.

## 6. Principii de produs

1.  **Value before data entry:** utilizatorul trebuie să vadă valoarea
    înainte de a completa un inventar exhaustiv.
2.  **Fast correction:** OCR-ul propune; utilizatorul confirmă sau
    corectează.
3.  **Approximate is useful:** cantitățile aproximative sunt acceptabile
    pentru MVP.
4.  **Action-oriented:** fiecare ecran trebuie să ajute utilizatorul să
    decidă ce face în continuare.
5.  **Savings with transparency:** economiile sunt estimări explicabile,
    nu promisiuni.
6.  **Family by design:** produsul trebuie să poată susține utilizarea
    comună a gospodăriei.

## 7. Domeniul MVP

### Inclus

-   autentificare;
-   gospodărie și membri;
-   inventar de alimente;
-   categorii și locații de depozitare;
-   adăugare manuală;
-   încărcare bon și extragere OCR asistată;
-   confirmare și editare rezultate OCR;
-   termen de valabilitate;
-   notificări;
-   sugestii simple de mese bazate pe stoc;
-   listă de cumpărături;
-   partajare de bază;
-   analytics și feedback.

### Exclus

-   integrare cu supermarketuri;
-   import automat din email;
-   catalog universal de coduri de bare;
-   sincronizare cu cântare sau dispozitive IoT;
-   planificare nutrițională avansată;
-   buget și prețuri exacte pentru fiecare magazin;
-   rețete premium complexe.

## 8. Fluxuri principale

### 8.1 Onboarding

1.  Utilizatorul creează cont.
2.  Creează gospodăria sau se alătură uneia.
3.  Alege obiectivul principal: economisire, reducerea risipei sau
    organizare.
4.  Adaugă primele produse manual sau scanează un bon.
5.  Primește o primă vedere asupra produselor și acțiunilor recomandate.

Criteriu: utilizatorul trebuie să ajungă la prima valoare în mai puțin
de 5 minute în testele de utilizabilitate.

### 8.2 Adăugare manuală

1.  Caută sau introduce numele produsului.
2.  Selectează categoria.
3.  Introduce cantitatea aproximativă și unitatea.
4.  Opțional, adaugă data expirării și locația.
5.  Salvează produsul.

### 8.3 Scanarea bonului

1.  Utilizatorul fotografiază sau încarcă bonul.
2.  Sistemul extrage liniile relevante și propune produse, cantități și
    date.
3.  Utilizatorul corectează și confirmă.
4.  Produsele confirmate sunt adăugate în inventar.
5.  Sistemul nu presupune că toate produsele cumpărate sunt încă
    disponibile în cantitatea inițială.

Notă de produs: bonul arată ce s-a cumpărat, nu cât a rămas. Pentru MVP,
utilizatorul trebuie să poată ajusta rapid cantitățile și să marcheze
produsele ca folosite.

### 8.4 Produse de consumat

-   inventarul afișează produsele apropiate de expirare;
-   utilizatorul poate marca produsul ca folosit, consumat sau aruncat;
-   aplicația propune o idee de masă simplă;
-   notificările sunt configurabile.

### 8.5 Sugestii de mese

-   utilizatorul selectează numărul de porții și timpul disponibil;
-   sistemul prioritizează produsele care trebuie folosite;
-   rețeta indică ingredientele existente și ingredientele lipsă;
-   utilizatorul poate adăuga ingredientele lipsă în lista de
    cumpărături.

### 8.6 Listă de cumpărături

-   utilizatorul adaugă produse manual sau dintr-o rețetă;
-   aplicația verifică inventarul;
-   utilizatorul poate confirma că are deja produsul și îl poate elimina
    sau reduce;
-   lista poate fi partajată cu gospodăria.

## 9. Cerințe funcționale

Priorități: P0 = obligatoriu pentru MVP; P1 = important dacă timpul
permite; P2 = ulterior.

  -----------------------------------------------------------------------
  ID                Cerință           Prioritate        Criteriu de
                                                        acceptare
  ----------------- ----------------- ----------------- -----------------
  FR-01             Înregistrare și   P0                Utilizatorul
                    autentificare                       poate crea cont
                                                        și se poate
                                                        autentifica
                                                        securizat

  FR-02             Creare gospodărie P0                Utilizatorul
                                                        poate crea o
                                                        gospodărie și
                                                        invita un membru

  FR-03             Inventar          P0                Utilizatorul
                                                        poate vedea,
                                                        adăuga, edita și
                                                        șterge produse

  FR-04             Categorii         P0                Produsele pot fi
                                                        filtrate după
                                                        categorii uzuale

  FR-05             Cantitate și      P0                Cantitatea poate
                    unitate                             fi aproximativă
                                                        și editată
                                                        ulterior

  FR-06             Expirare          P0                Data poate fi
                                                        introdusă și
                                                        afișată cu nivel
                                                        de urgență

  FR-07             Scanare bon       P0                Sistemul extrage
                                                        propuneri de
                                                        produse din
                                                        imagine

  FR-08             Confirmare OCR    P0                Nicio linie OCR
                                                        nu intră în
                                                        inventar fără
                                                        confirmarea
                                                        utilizatorului

  FR-09             Ajustare stoc     P0                Utilizatorul
                                                        poate marca
                                                        produsul consumat
                                                        sau ajusta
                                                        cantitatea

  FR-10             Notificări        P0                Utilizatorul
                                                        primește
                                                        notificări
                                                        configurabile
                                                        pentru produse
                                                        apropiate de
                                                        expirare

  FR-11             Sugestii de mese  P0                Sistemul propune
                                                        cel puțin 3 idei
                                                        pe baza stocului
                                                        disponibil

  FR-12             Listă de          P0                Utilizatorul
                    cumpărături                         poate crea și
                                                        bifa produse

  FR-13             Verificare stoc   P0                Aplicația
                    pentru listă                        semnalează
                                                        produsele deja
                                                        existente în
                                                        inventar

  FR-14             Partajare         P1                Membrii
                    gospodărie                          autorizați văd și
                                                        actualizează
                                                        același inventar

  FR-15             Istoric de        P1                Utilizatorul
                    utilizare                           poate vedea
                                                        produse consumate
                                                        și ajustări

  FR-16             Estimare economii P1                Aplicația
                                                        afișează o
                                                        estimare
                                                        explicată și
                                                        editabilă

  FR-17             Abonament Premium P1                Utilizatorul
                                                        poate vedea
                                                        planurile și
                                                        iniția abonarea

  FR-18             Export și         P0                Utilizatorul
                    ștergere date                       poate solicita
                                                        exportul și
                                                        ștergerea datelor
  -----------------------------------------------------------------------

## 10. Cerințe non-funcționale

-   PWA responsive pentru mobil și desktop.
-   Interfața MVP în limba română; arhitectură pregătită pentru
    localizare.
-   Timp de răspuns uzual sub 2 secunde pentru operații standard, fără a
    include procesarea OCR.
-   Procesarea OCR trebuie să fie asincronă și să afișeze status.
-   Accesul la datele unei gospodării trebuie izolat strict.
-   Criptare în tranzit și protecția fișierelor stocate.
-   Backup automat și procedură testată de restaurare.
-   Logare și monitorizare erori.
-   Conformitate GDPR: minimizare, scop clar, export, ștergere și
    retenție documentată.
-   Disponibilitate țintă MVP: 99,5% lunar, obiectiv intern, nu SLA
    contractual.

## 11. Reguli de business

-   Fiecare produs aparține unei gospodării.
-   Datele OCR sunt propuneri și necesită confirmare.
-   Dacă data expirării nu este prezentă pe bon, sistemul nu trebuie să
    o inventeze.
-   Durata de valabilitate sugerată poate fi afișată doar ca estimare și
    trebuie confirmată de utilizator.
-   Produsele pot avea locații: frigider, congelator, cămară sau altele.
-   O rețetă trebuie să distingă ingredientele disponibile de cele
    lipsă.
-   Lista de cumpărături nu scade automat stocul.
-   Economiile estimate trebuie să explice metoda de calcul și să
    permită corectarea valorilor.
-   Notificările pot fi dezactivate sau configurate de utilizator.

## 12. AI și OCR

### Utilizări permise în MVP

-   extragerea textului și liniilor de pe bon;
-   normalizarea denumirilor de produse;
-   clasificarea produselor în categorii;
-   propuneri de rețete pe baza ingredientelor disponibile.

### Limitări și controale

-   confirmare umană înainte de salvarea datelor OCR;
-   fallback pentru introducere manuală;
-   nu se inventează prețuri, cantități sau date de expirare;
-   se transmit către furnizor doar datele necesare;
-   se măsoară rata de corectare a OCR și costul per bon;
-   logicile de inventar, notificare și abonament rămân deterministe.

## 13. Model de date --- entități principale

-   **User:** id, email, display_name, locale, created_at.
-   **Household:** id, name, owner_user_id, created_at.
-   **HouseholdMember:** household_id, user_id, role, status.
-   **FoodItem:** id, household_id, name, normalized_name, category_id,
    quantity, unit, storage_location, expiry_date, status, created_at,
    updated_at.
-   **Category:** id, name, icon.
-   **Receipt:** id, household_id, file_key, purchased_at,
    merchant_name, processing_status, created_at.
-   **ReceiptLine:** id, receipt_id, raw_text, normalized_name,
    quantity, unit, price, confidence, confirmed.
-   **ShoppingList:** id, household_id, name, status, created_by,
    created_at.
-   **ShoppingListItem:** id, shopping_list_id, name, quantity, unit,
    checked, matched_food_item_id.
-   **RecipeSuggestion:** id, household_id, title, ingredients_json,
    instructions, generated_at, feedback.
-   **NotificationPreference:** user_id, expiry_reminders, channel,
    lead_time.
-   **Subscription:** household_id, provider, plan, status,
    current_period_end.
-   **AuditEvent:** household_id, actor_user_id, entity_type, entity_id,
    action, created_at.

## 14. API --- resurse orientative

-   `POST /api/auth/register`
-   `GET /api/households/current`
-   `POST /api/households`
-   `GET /api/food-items`
-   `POST /api/food-items`
-   `PATCH /api/food-items/{id}`
-   `DELETE /api/food-items/{id}`
-   `POST /api/receipts`
-   `GET /api/receipts/{id}/status`
-   `POST /api/receipts/{id}/confirm`
-   `POST /api/food-items/{id}/consume`
-   `GET /api/expiry/upcoming`
-   `POST /api/recipe-suggestions`
-   `GET /api/shopping-lists`
-   `POST /api/shopping-lists`
-   `POST /api/shopping-lists/{id}/items`
-   `PATCH /api/shopping-list-items/{id}`
-   `POST /api/households/{id}/invitations`
-   `GET /api/subscription`
-   `POST /api/subscription/checkout`
-   `POST /api/privacy/export`
-   `DELETE /api/privacy/account`

## 15. Analytics și KPI

### North Star Metric

**Gospodării active săptămânal care folosesc inventarul pentru cel puțin
o decizie de masă sau cumpărare.**

### Evenimente

-   `signup_completed`
-   `household_created`
-   `first_food_item_added`
-   `receipt_uploaded`
-   `receipt_confirmed`
-   `food_item_consumed`
-   `expiry_reminder_opened`
-   `recipe_suggestion_generated`
-   `recipe_suggestion_used`
-   `shopping_list_created`
-   `shopping_item_checked`
-   `subscription_started`
-   `subscription_cancelled`

### KPI

-   activare: gospodărie care adaugă 10 produse și creează o listă sau
    folosește o sugestie;
-   time-to-first-value;
-   WAU/MAU;
-   retenție D7 și D30;
-   procent bonuri confirmate fără corecții majore;
-   rata de utilizare a sugestiilor;
-   liste create și bifate;
-   conversie Free → Premium;
-   churn lunar;
-   cost AI/OCR per utilizator activ;
-   economii estimate/confirmate de utilizator.

## 16. Monetizare

Ipoteze de test: - Free: inventar limitat și funcții de bază. - Premium:
3,99 EUR/lună sau 39,99 EUR/an. - Family: 5,99 EUR/lună, cu partajare și
funcții extinse.

Limitele exacte ale planului Free trebuie stabilite după testele de
utilizare. Nu bloca funcția centrală de economisire într-un mod care
împiedică utilizatorul să experimenteze valoarea.

## 17. Arhitectură și stack

-   React + TypeScript + PWA, găzduit pe Netlify.
-   API în TypeScript pe Netlify Functions (serverless), modular
    monolith; PHP Symfony nu mai este folosit.
-   PostgreSQL gestionat prin Supabase, în regiune UE.
-   Supabase Storage (S3-compatible) în UE.
-   Supabase Auth pentru OAuth/email authentication.
-   Aplicația React accesează datele doar prin API-ul propriu, nu
    direct baza de date.
-   Adaptoare pentru bază de date, autentificare, stocare, AI și
    găzduirea funcțiilor, pentru o migrare ulterioară pe AWS (Amazon
    RDS, Cognito, S3, Lambda).
-   Procesări asincrone prin funcții de fundal și programate (Netlify
    sau Supabase), stabilite în design.
-   OCR/AI prin model multimodal găzduit, prin adaptor independent de
    furnizor.
-   Plăți amânate după MVP; în MVP doar pagina de planuri, fără
    checkout.
-   Email tranzacțional (inclusiv memento-uri de expirare).
-   Sentry și logging.
-   Depozit GitHub cu deployment pe Netlify; staging separat și backup
    automat.

## 18. Roadmap MVP --- 8 săptămâni

  Săptămâna   Livrabile
  ----------- -----------------------------------------------------------------
  1           Interviuri, validare problemă, prototip UX, definire evenimente
  2           Setup proiect, autentificare, gospodărie, design system
  3           CRUD inventar, categorii, cantități, locații
  4           Upload bon, OCR, confirmare și corectare
  5           Expirare, notificări, ajustare stoc
  6           Sugestii de mese și listă de cumpărături
  7           Partajare de bază, analytics, privacy flows
  8           QA, test pilot, optimizare onboarding și lansare controlată

Calendarul este estimativ pentru un fondator cu disponibilitate
suficientă și poate necesita ajustări.

## 19. User stories reprezentative

### US-01 --- Adaugă produs manual

Ca utilizator, vreau să adaug rapid un aliment, pentru a-mi actualiza
inventarul.

**Acceptare:** - pot introduce numele produsului; - pot selecta
categoria; - pot seta cantitatea și unitatea; - pot adăuga opțional
expirarea și locația; - produsul apare imediat în inventar.

### US-02 --- Scanează bonul

Ca utilizator, vreau să încarc un bon, pentru a evita introducerea
manuală a fiecărui produs.

**Acceptare:** - pot încărca o imagine; - văd statusul procesării; - văd
liniile extrase și nivelul de încredere, dacă este disponibil; - pot
corecta sau elimina linii; - nimic nu este salvat în inventar înainte de
confirmare.

### US-03 --- Folosește produsele apropiate de expirare

Ca utilizator, vreau să văd ce trebuie consumat curând, pentru a reduce
risipa.

**Acceptare:** - văd produsele ordonate după data expirării; - pot marca
un produs ca utilizat/consumat; - pot primi o notificare
configurabilă; - dacă nu există o dată sigură, produsul nu este
prezentat ca expirând la o dată inventată.

### US-04 --- Planifică o masă din stoc

Ca utilizator, vreau să primesc idei de mese folosind alimentele
existente.

**Acceptare:** - pot selecta timpul și numărul de porții; - sugestiile
prioritizează produsele apropiate de expirare; - ingredientele lipsă
sunt separate clar; - pot trimite ingredientele lipsă în lista de
cumpărături.

### US-05 --- Evită cumpărăturile duplicate

Ca utilizator, vreau ca lista de cumpărături să verifice inventarul,
pentru a nu cumpăra produse pe care le am deja.

**Acceptare:** - pot adăuga un produs în listă; - aplicația semnalează
potriviri din inventar; - pot păstra, reduce sau elimina produsul; -
lista poate fi bifată și partajată.

## 20. Riscuri, dependențe și întrebări deschise

Riscuri: - utilizatorii nu mențin inventarul actualizat; - bonurile au
formate diferite și denumiri ambigue; - cantitățile de pe bon nu
reflectă stocul rămas; - sugestiile de rețete pot fi irelevante; -
utilizatorii apreciază produsul, dar nu plătesc; - costul de achiziție
poate depăși valoarea abonamentului.

Întrebări deschise: - care este cea mai bună metodă de onboarding:
inventar manual, bon sau combinație? - ce nivel de precizie OCR este
suficient pentru lansare? - ce funcții justifică Premium fără a bloca
valoarea de bază? - ce canal aduce gospodării active, nu doar
instalări? - cum se măsoară economiile fără a induce în eroare?

## 21. Criterii de acceptare pentru lansare

MVP poate fi lansat în pilot dacă: - utilizatorii pot crea cont și
gospodărie; - inventarul poate fi gestionat fără erori critice; -
bonurile pot fi procesate și confirmate manual; - utilizatorul poate
vedea produse de consumat; - poate genera sugestii de mese și liste de
cumpărături; - datele sunt izolate între gospodării; - exportul și
ștergerea datelor sunt implementate sau există un proces operațional
sigur; - evenimentele cheie sunt măsurate; - există backup, monitorizare
și suport pentru raportarea problemelor.

## 22. Plan de validare

Înainte de dezvoltarea completă: - 20 de interviuri cu persoane care fac
cumpărături pentru gospodărie; - prototip testat cu minimum 10
utilizatori; - landing page cu două mesaje alternative; - concierge MVP
pentru procesarea bonurilor; - test transparent de disponibilitate de
plată la 3,99 EUR/lună.

Praguri propuse: - minimum 12/20 interviuri confirmă problema; - minimum
5% înscrieri din vizitele landing page; - 10 utilizatori activi în
pilot; - 5 intenții concrete de plată; - minimum 40% dintre utilizatorii
pilot activi în ultima săptămână a testului de 14 zile.

Aceste praguri sunt reguli de decizie pentru experiment, nu
benchmark-uri de industrie.
