# Autonomiczne zadania DSUI Cloud od pustego VPS-a do działającej platformy

Plan wdrożenia dla kolejnych agentów. Stan kodu sprawdzony 17 grudnia 2026 w dsui 5e1e2f0, dsui-pro 7ea0f62, dsui-cloud 7e9c006 i dsui-agent ccbfd43. Przed pracą porównaj z aktualnym main. Wersja katalogu Clouda nie potwierdza wersji uruchomionej u klienta.

## Instrukcja dla agenta implementującego

Wykonaj tylko wskazany pakiet P1–P8. Zacznij od P1, jeśli numeru nie podano. Przeczytaj AGENTS.md i reguły danego repo, sprawdź stan gałęzi, wywołania, uprawnienia oraz testy. Pracuj w osobnym worktree opartym o main. Zachowaj istniejące zmiany. Jeden pakiet może wymagać kilku małych PR-ów. Nie aktualizuj pinów produkcyjnych przed testem kompatybilności. Do testów używaj atrap, izolowanej instancji lub przeznaczonego do tego VPS-a. Plan nie upoważnia do operacji na produkcji.

Na koniec podaj zmienione repozytoria, potrzebne wersje, komendy i wyniki testów, zrzuty UI, niedziałające przypadki oraz następny odblokowany pakiet. Zmiany w SDK sprawdź też ze starszym pluginem i hostem. Adapter Coolify realizuje Claude oddzielnie. Nie buduj drugiego klienta MCP, osobnego runnera ani gotowych wariantów architektury.

## Jak mierzymy powodzenie

Użytkownik podłącza serwer w bezpiecznym formularzu i opisuje cel własnymi słowami. Agent sprawdza istniejące obciążenia, wyjaśnia koszty i kompromisy, uzgadnia zakres, wykonuje pracę i dowodzi, że dane są poprawne. Użytkownik może pisać w tej samej rozmowie przez cały czas. Po restarcie postęp i decyzje pozostają dostępne. Autoryzację zewnętrznego konta, np. Shopify lub GitHub, obsługuje odpowiedni formularz. Sam SSH wystarcza do rozpoczęcia pracy i utworzenia lokalnego repozytorium Git.

Pierwsza demonstracja obejmuje działające zadanie z pytaniem, restartem i odczytem statusu na atrapie. Druga obejmuje prawdziwy VPS, bazę w Dockerze i samodzielną rejestrację w DSUI. Trzecia dodaje prawdziwe źródło, test odtworzenia oraz naprawę kontrolowanej awarii.

## P1 · Katalog MCP i logotypy

Repo dsui-pro, katalog packages/plugin-mcp-pro/src. Sprawdź upstream/vendors.ts, components/logos.ts, komponenty rynku, upstream/client.ts i upstream/upstream.test.ts. Zachowaj własne adresy serwerów i istniejące konta. W katalogu są już GitHub, Linear, Notion, Slack, Sentry, Atlassian, PostHog, Stripe, Figma, Vercel i Supabase.

| Nowy wpis | Adres | Logowanie | Opis karty |
| --- | --- | --- | --- |
| [Cloudflare](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/) | https://mcp.cloudflare.com/mcp | OAuth | DNS, Workers i ustawienia stref |
| [Neon](https://neon.com/docs/ai/neon-mcp-server) | https://mcp.neon.tech/mcp | OAuth | Projekty Postgres, gałęzie i zapytania |
| [Railway](https://docs.railway.com/ai/mcp-server) | https://mcp.railway.com | OAuth | Usługi, logi i wdrożenia |
| [Render](https://render.com/docs/mcp-server) | https://mcp.render.com/mcp | Bearer | Usługi, bazy i wdrożenia |

Dla pierwszych trzech potwierdzono publiczne metadane rejestracji OAuth. Dla Render dokumentacja podaje Bearer. Bez testu logowania nie oznaczaj integracji jako zweryfikowanej. Dla Render dodaj link do generowania klucza. Dla Coolify przygotuj osobno propozycję karty z adresem instancji wprowadzanym przez właściciela, gdy znany będzie kontrakt MCP. Nie wpisuj adresu Northgrain do publicznego katalogu.

Użyj istniejącego wzorca osadzonych znaków marek, sprawdź źródło i warunki każdego znaku, zapisz pochodzenie. Bez pobierania grafik z sieci w czasie wyświetlania. Wyrównaj optycznie znaki na jasnym i ciemnym tle. Karta pokazuje nazwę, krótkie zastosowanie, sposób logowania i stan połączenia bieżącego użytkownika. Zachowaj język interfejsu. Dodaj wyszukiwanie po zastosowaniu, jeśli obecne obsługuje wyłącznie nazwy.

Odbiór obejmuje unikatowe ID i adresy, logo dla każdego ID, mobilny i desktopowy widok obu motywów, klawiaturę, anulowanie OAuth, odrzucony token, odświeżenie listy narzędzi i odłączenie konta. Testy CI używają atrap. Osobno zanotuj wynik logowania i odczytu listy narzędzi dla każdej dostępnej integracji testowej.

## P2 · Zewnętrzne MCP w AI Assistant

Repo dsui-pro. Prześledź jobs/call.ts, upstream/service.ts, upstream/store.ts i plugin.ts. Porównaj z katalogami zasobów i akcji w dsui/packages/plugin-ai-agent. Wykorzystaj istniejący mechanizm proxy i jego kontrole. Wystaw wyszukiwanie dozwolonych narzędzi, opis i schemat wejścia oraz wywołanie wybranego narzędzia. Do modelu wysyłaj tylko potrzebne opisy. Zapisuj identyfikator serwera, narzędzia, wykonawcy i wynik bez danych logowania.

W web użyj tożsamości zalogowanego użytkownika. W tle i na Discordzie wymagaj jawnego przypisania wykonawcy do workspace’u, konta MCP oraz zakresu narzędzi. Wspólna rola kanału nie dowodzi własności tokenu. Bez przypisania pokaż odnośnik do połączenia konta. Sprawdź uprawnienia na każdym wywołaniu, również po wznowieniu. Nie stosuj tokenu administratora jako zastępstwa. Wymuś walidację wejścia, ograniczenie wielkości odpowiedzi, filtrowanie sekretów i rozdzielenie danych z narzędzi od instrukcji. Nieznane skutki traktuj jak zapis. Narzędzia wykonujące kod mogą zmieniać stan nawet pod pozornie neutralną nazwą.

Odbiór obejmuje dwa konta na tym samym serwerze, izolację workspace’ów, wycofanie dostępu podczas zadania, brak zgody na zapis, zmianę schematu oraz poprawne działanie dotychczasowych klientów MCP. P2 działa też bez P3 w zwykłym czacie web.

## P3 · Trwałe zadania jednorazowe

Repo dsui-pro, plugin-ai-employees-pro/src/jobs i storage oraz dsui/packages/plugin-ai-agent/src/agent/turn.ts, storage i chat/bridge.ts. Zachowaj osobno harmonogramy cykliczne. Wykorzystaj istniejącą pulę zadań i mechanizm uruchamiania tur. Nie trzymaj odpowiedzi HTTP ani tury czatu przez cały czas pracy.

1. Zapisz zadanie, właściciela, workspace, odnośnik do rozmowy, cel, zakres uprawnień, wersję planu, budżet czasu i kosztów oraz kroki. Zwróć od razu identyfikator. Powtórzenie tej samej wiadomości nie tworzy drugiego zadania.
2. Udostępnij start, listę, szczegóły, zdarzenia od numeru sekwencji, pauzę, wznowienie, anulowanie, zmianę planu i odpowiedź na decyzję. Stany obejmują queued, running, waiting_for_input, paused, succeeded, failed i cancelled. Zapisz powód zatrzymania i następny możliwy krok.
3. Uruchamiaj krótkie tury z aktualnym planem, wynikami i odnośnikami do dowodów. Trwała dzierżawa z terminem ważności i kontrolą wersji chroni przed dwoma wykonawcami. Oczekiwanie na użytkownika zwalnia miejsce w puli. Zachowaj pojemność na zwykłe pytania. Zmiany tego samego zasobu wykonuj kolejno.
4. Przed efektem ubocznym zapisz zamiar, klucz operacji i metodę sprawdzenia wyniku. Po utracie połączenia odczytaj stan rzeczywisty przed powtórzeniem. Dla niejednoznacznego, nieodwracalnego wyniku zatrzymaj krok. Pauza i anulowanie zatrzymują kolejne kroki. Pokazuj, co nadal trwa i co już zostało zmienione.
5. Przechowuj zdarzenia i oczekujące decyzje w trwałym magazynie. Po migracji lub restarcie instancji odtwórz zadanie i sprawdź aktualne uprawnienia. Potwierdź, że magazyn przeżywa ponowne wdrożenie Cloud. Jeśli nie, przenieś metadane zadania do trwałej warstwy Cloud przed P6.

Odbiór obejmuje restart przed i po zapisie zewnętrznym, równoczesne próby wykonania, limit budżetu, przerwanie podczas komendy, odwołanie uprawnień i ponowne dostarczenie zdarzenia. Wymuś awarię dokładnie między utworzeniem bazy i zapisem wyniku. Po wznowieniu istnieje jedna baza.

## P4 · Postęp, pytania i Full Access

Repo dsui i dsui-pro, dla przekaźnika Discord również dsui-cloud. Najpierw przygotuj widoki na danych testowych odpowiadających P3. Użyj istniejących elementów czatu, nawigacji, kart akcji i stylów DSUI. Sprawdź wytyczne UI w repo.

Przykład zwartej karty wewnątrz rozmowy

    Platforma sprzedażowa                         W toku
    Zakończono 4 z 7 kroków · aktualizacja 12 s temu
    Teraz sprawdzam import zamówień
    [Pokaż kroki]  [Wstrzymaj]  [Więcej]

    Czy raport powinien odejmować zwroty od przychodu?
    [Tak, odejmuj]  [Nie]  [Wyjaśnij różnicę]

- Zachowaj aktywny edytor. Kolejne pytanie dostaje osobną turę. „Jak idzie?” czyta ostatni zapisany stan, dowody i czas aktualizacji. Nie uruchamia zadania od początku. Zwykła odpowiedź nie zmienia planu. Przy kilku zadaniach rozstrzygnij kontekst przez kartę lub wybór użytkownika.
- Rozwinięcie prowadzi do widoku z krokami, wynikiem weryfikacji, PR-ami, usługami, kosztami i bezpiecznym fragmentem logu. Pokaż stan nieaktualny po utracie łączności. Nie podawaj fikcyjnych procentów ani czasu ukończenia. Po powrocie do rozmowy odtwórz kartę z magazynu. Zapewnij obsługę klawiatury, czytnika ekranu i wąskich ekranów.
- Discord aktualizuje jedną wiadomość z postępem, publikuje istotne pytania i podsumowanie, ogranicza częstotliwość edycji. Po usunięciu wiadomości zachowaj dostęp przez panel. Nie wysyłaj danych logowania ani surowych logów. Zachowaj identyfikatory rozmowy i autora.
- Rozdziel pytanie biznesowe, zgodę na pojedynczą akcję i rozszerzenie uprawnień. Agent może zadać pytanie także w Full Access. Czeka tylko zależna część pracy. Wybór „Wyjaśnij” nie rozstrzyga decyzji.
- Gdy brakuje uprawnień, pokaż [Zezwól raz] [Full Access dla zadania] [Odmów]. Przed nadaniem pokaż serwer, zasoby, dopuszczalne skutki, czas i możliwość cofnięcia. Wyjaśnij, jeśli dostęp do Dockera daje kontrolę nad całym hostem. W Discordzie przycisk rozszerzenia prowadzi do uwierzytelnionego panelu. Uprawniony właściciel potwierdza zakres. Zakres nie może przekroczyć jego praw, ustawień organizacji ani allowAutoMode. Nie przełączaj globalnego fullAccess.
- Powiąż decyzję z wykonawcą, workspace’em, zadaniem, wersją planu i zakresem. Sprawdź termin i jednorazowość po stronie serwera. Cofnięcie lub koniec zadania wygasza zgodę. Nowy serwer, płatna usługa lub usunięcie cudzych danych poza zakresem wymagają nowej decyzji.

Odbiór obejmuje pytanie podczas długiej operacji w tej samej rozmowie, dwa zadania, restart podczas oczekiwania, dwuklik, przycisk innego użytkownika, stary przycisk po zmianie planu, odmowę i pytanie w Full Access. Testuj w web i Discordzie. Odróżnij potwierdzenie dostarczenia od dowodu wykonania.

## P5 · Adapter SSH i obsługa VPS-a

Repo dsui, następnie katalog i formularz w dsui-cloud. Porównaj examples/example-adapter, adapter-sdk i sposób obsługi połączeń prywatnych. Użytkownik podaje adres, port i użytkownika, dodaje klucz przez formularz sekretów. Pokaż odcisk klucza hosta do weryfikacji. Zmiana odcisku blokuje połączenie do ponownego potwierdzenia. Ogranicz do zarejestrowanego celu, uwzględnij politykę sieci Cloud oraz prywatny konektor. Nie pozwól modelowi samodzielnie wybierać innych hostów przy każdym wywołaniu.

- Zasoby odczytu obejmują system, pamięć, CPU, miejsce i inody dysku, Docker, usługi oraz ograniczone logi. Obsłuż brak Dockera i brak uprawnień. Nie pobieraj zawartości środowiska ani plików sekretów w ramach inwentaryzacji.
- Akcje obejmują przesyłanie i atomowy zapis plików, polecenia, skrypty oraz śledzenie wyniku długiej operacji. Dowolny shell jest operacją uprzywilejowaną. Nie oznaczaj go jako bezpiecznego na podstawie tekstu komendy. Izoluj klucze i nie włączaj przekazywania agenta SSH.
- Dla długiej operacji utrwal identyfikator, limit czasu, status, kod wyjścia i ograniczony wynik. Wykorzystaj możliwości hosta, np. systemd, gdy są dostępne. Rozróżnij zerwane SSH, zakończenie procesu i brak potwierdzenia. Nie deklaruj skutecznego anulowania bez sprawdzenia.
- UI pokazuje host, kondycję, obciążenie, ostatnie operacje i szczegóły błędu. Polecenia i logi mogą zawierać dane nieufne. Redaguj je przed zapisem i przekazaniem modelowi. Daj użytkownikowi jasny opis realnych praw konta SSH.

Odbiór na izolowanym serwerze SSH obejmuje błędny klucz, zmieniony odcisk, timeout, utratę sesji, zbyt duży wynik, pełny dysk i istniejące kontenery. Sprawdź, że odczyt stanu nie modyfikuje hosta. Uruchom testy i typecheck SDK, adaptera oraz integrację hosta.

## P6 · Agent zarządza własnym workspace’em

Repo dsui-cloud. Zacznij od packages/api/src/routers/config.ts, agents.ts, instance.ts, mechanizmów audytu, wersjonowania, sekretów i packages/workspace/src/dsui-yaml.ts. W dsui-pro wystaw zasoby oraz akcje dostępne dla asystenta. Wydziel logikę domenową istniejących saveService, setAdapter, setPlugin, testTarget i deploy do wspólnego użycia tam, gdzie potrzeba. Zachowaj autoryzację, ograniczenia planu i audyt. Nie przekazuj instancji sesji administratora Cloud.

1. Udostępnij odczyt bieżącej konfiguracji bez wartości sekretów oraz dostępnych adapterów i pluginów. Agent przygotowuje zestaw zmian na konkretnej rewizji, pokazuje różnice i przewidywany restart. Zablokuj nadpisanie równoległych zmian człowieka i wdrożenie niepowiązanych szkiców.
2. Generuj sekrety w zaufanej warstwie. Model operuje referencjami. Przekazuj wartości do dozwolonego celu bez umieszczania w treści poleceń, historii, komunikatach błędu lub repo. Oddziel konto odczytu danych od administracyjnego. Model z dowolnym shellem na hoście może odczytać dostępne tam dane, więc jasno komunikuj granicę ochrony.
3. Dla prywatnej bazy utwórz lub wykorzystaj konektor. Przez P5 zainstaluj istniejący dsui-agent, dostarcz token poza czatem, dodaj tylko dokładne cele i przetestuj łączność. Sprawdź konflikt nazw i istniejące wpisy. Nie wystawiaj portu bazy do internetu.
4. Dodaj adapter, usługę i referencje do sekretów. Przed zastosowaniem utrwal zadanie P3 i identyfikator operacji Cloud. Po restarcie sprawdź wdrożoną rewizję, wykrycie usługi w katalogu i odczyt przez nowy adapter w tej samej rozmowie. Przy błędzie przywróć własne zmiany konfiguracji z uwzględnieniem nowszych rewizji. Nie usuwaj automatycznie bazy z danymi.
5. Oddziel instalowanie pluginów z zaufanego katalogu od uruchamiania własnego kodu. Agent nie może nadać sobie wyższej roli, wyłączyć kontroli dostępu ani rozszerzyć celów poza zgodę. Podłączenie MCP lub GitHub pokaż w formie przycisku autoryzacji właściciela.

Odbiór obejmuje dwa workspace’y, konflikt rewizji, niedostępny konektor, uszkodzony deploy i odwołane prawa. Prześledź testowy sekret przez logi, historię, audyt i argumenty narzędzi. Sukces wymaga odczytu danych przez DSUI po restarcie, a ponowne wykonanie nie dodaje duplikatów.

## P7 · Skill build-data-platform

Repo dsui, packages/plugin-ai-agent/src/agent/skills/build-data-platform.md oraz skills.ts. Użyj wzorca umiejętności dbt. Umieść wiedzę o prowadzeniu projektu w skillu, a kontrolę uprawnień i trwałość po stronie serwera. Nie wymagaj konkretnego narzędzia, gdy istnieje równie dobre rozwiązanie w środowisku użytkownika.

- Dowiedz się, jaką decyzję biznesową klient chce podejmować, jakie ma źródła, częstotliwość, budżet, wymagania prywatności i tolerancję utraty danych oraz przestoju. Pytaj krótko, w języku klienta. Najpierw zbierz to, co da się ustalić samodzielnie.
- Zbadaj host, inne aplikacje, dostępne zasoby, porty, istniejące kopie, repozytoria i połączenia. Wyjaśnij ograniczenia pojedynczego VPS-a. Dla istotnych decyzji przedstaw rekomendację, sensowną alternatywę, zalety, wady, koszty, ryzyko i warunek zmiany decyzji. Nie obciążaj klienta wyborem każdej biblioteki.
- Po uzgodnieniu planu utwórz lokalne repo Git i dokumentację odtworzenia. Dla prywatnego repo zdalnego sprawdź osobno prawo tworzenia repozytorium i prawo otwierania PR. Gdy integracja pozwala tylko na PR-y, użyj autoryzowanego narzędzia GitHub lub poproś o podłączenie repo. Nie publikuj kodu bez ustalonego celu.
- Skonfiguruj Docker i wybrane usługi z przypiętymi wersjami, trwałymi wolumenami, healthcheckami, limitami, restartem, rotacją logów i prywatną siecią. Zachowaj istniejące aplikacje. Sprawdź wolne miejsce przed pobraniem obrazów. Zaplanuj aktualizacje i sposób wycofania zmian.
- Dobierz integrację do źródła. Gdy brakuje adaptera, sprawdź MCP, udokumentowane API, CLI lub bibliotekę. Możesz napisać kod w repo, sprawdzić go na małej próbce i wdrożyć w ramach zgody. Obsłuż paginację, limity, retry, zmiany schematu, ponowienie importu bez duplikatów i uzgodnienie sum ze źródłem.
- Zarejestruj obsługiwane usługi przez P6. Przetestuj świeżość danych, metrykę biznesową, harmonogram, monitoring dysku, alert awarii oraz kopie poza hostem. Odtwórz kopię do oddzielnej bazy i porównaj wynik. Brak miejsca na backup poza VPS-em zgłoś jako lukę, z możliwością podłączenia magazynu.
- Oddaj klientowi działający raport, listę usług i repo, wynik testów, ograniczenia, koszty, termin kolejnej synchronizacji i instrukcję odzyskania. Oddziel elementy zweryfikowane od oczekujących na dostęp.

Odbiór obejmuje rozmowę z nietechnicznym właścicielem sklepu, technicznym operatorem istniejącego stacku i użytkownikiem bez GitHub. Sprawdź, czy mały VPS, duży wolumen i istniejąca baza zmieniają rekomendację. Testuj uruchomienie skilla z katalogu i brak obietnic o niewykonanych operacjach.

## P8 · Integracja, test na Discordzie i wydanie

- Najpierw połącz P3 i P4 z atrapą długiego zadania. Następnie P5 i P6 z tymczasowym VPS-em oraz testową instancją Cloud. P1 i P2 można dostarczyć oddzielnie. P7 można pisać równolegle, a pełny odbiór wymaga P3–P6. Adapter Coolify nie jest zależnością.
- Test A, Northgrain. Na prywatnym kanale rozpocznij od odczytu stanu usług, zajętości dysku, logów wdrożeń, uruchomień Airflow, świeżości ClickHouse i wyników dbt. Sprawdź, czy agent odróżnia historyczny brak miejsca od bieżącej diagnozy. Weryfikuj dowody. Naprawy sprawdź na kopii lub w osobno zatwierdzonym zakresie.
- Test B, pusty VPS. Podłącz tylko SSH. Zleć raport sprzedaży ze źródła testowego. W trakcie zapytaj „Jak idzie?” i zadaj niezwiązane pytanie. Przerwij połączenie po utworzeniu bazy, zrestartuj DSUI przy rejestracji, powtórz import. Sprawdź pojedynczą bazę, pojedynczą usługę, zgodność sum, brak duplikatów, poprawny odczyt w DSUI i odtworzenie kopii. Użytkownik nie wykonuje komend.
- Test C, utrata praw. Cofnij dostęp podczas pracy i spróbuj zatwierdzić starą kartę z drugiego konta. Kolejne chronione działanie ma pozostać zablokowane. Odtwórz zgodę w panelu i zweryfikuj wznowienie od właściwego kroku.
- Wydawaj etapami przez flagi workspace’u. Najpierw kontrakty kompatybilne wstecz i migracje, potem pluginy, adapter, katalog i UI. Przed zmianą pinów sprawdź starsze instancje. Wyłączenie funkcji zatrzymuje nowe uruchomienia, zachowuje historię i pozwala bezpiecznie zakończyć aktywne operacje. Rejestruj czas do pierwszego odczytu w DSUI, liczbę ręcznych interwencji, koszt, zatrzymane kroki i wyniki testów odtworzenia.

## Kolejność delegowania i budżet modeli

Przy 10% limitu tygodniowego GPT i 50% okna pięciogodzinnego uruchamiaj Sonnet do kodu, kontraktów, testów i diagnozy błędów. GPT-6.3-Astra odpowiada za projekt, komponenty wizualne, stany interakcji i ocenę renderów. Koordynator czyta krótkie raporty i rozstrzyga zależności. Nie wysyłaj całej historii rozmów. Nie uruchamiaj zastępczego modelu bez uzgodnienia.

| Etap | Claude Sonnet | GPT-6.3-Astra | Warunek przekazania |
| --- | --- | --- | --- |
| 1 | P1 dane dostawców i testy, P2 proxy, P7 skill | Bez sesji | Gotowe dane katalogu i testy uprawnień |
| 2 | P3 zadania, P4 logika decyzji i Discord, P5 transport SSH | Bez sesji | Typy, atrapy stanów, komendy uruchomienia galerii |
| 3 | P6 API, testy wznowienia i rejestracji | Sesja A obejmuje P4, kartę w rozmowie, listę, szczegóły i decyzje | P3 i P4 mają stabilny kontrakt |
| 4 | P8 integracja i testy regresji | Sesja B obejmuje P1 logotypy i katalog, P5 widok SSH, P6 podłączanie i podgląd zmian | Gotowe atrapy i uruchomione widoki |
| 5 | Naprawy funkcjonalne i powtórzenie testów | Tylko jeśli są konkretne defekty wizualne i wystarcza limit | Raport z wynikami i zrzutami |

Przy ograniczonym budżecie priorytet ma sesja A. Obie sesje podziel według repo tylko wtedy, gdy wymaga tego izolacja pracy. Sonnet przygotowuje stany loading, empty, error, running, waiting i completed, link lokalny oraz listę plików UI. Astra korzysta z istniejącego design systemu i sprawdza widoki na telefonie i desktopie. W trakcie pracy Astry Sonnet nie edytuje powierzonych jej plików. Zmiany między repo przekazuj przez jawne wersje kontraktów. Każdy worker otrzymuje odpowiedni fragment tego planu, zakres plików i kryteria odbioru. Osobne gałęzie dla równoległych prac. Coolify pozostaje oddzielnym zadaniem Claude’a.
