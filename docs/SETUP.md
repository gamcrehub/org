# Как начать работать с проектом (Windows)

Инструкция для новичка. За 15–20 минут вы поставите Git, подключитесь к репозиторию
[gamcrehub/org](https://github.com/gamcrehub/org) и настроите Claude так, чтобы он мог
править сайт и добавлять задачи на доску [проекта](https://github.com/users/gamcrehub/projects/1/views/1).

## 0. Что нужно заранее

- Аккаунт на [github.com](https://github.com).
- Попросите владельца (`gamcrehub`) добавить вас:
  - в репозиторий: **Settings → Collaborators → Add people**;
  - в доску: **Project → ⋯ → Settings → Manage access**, роль **Write**.
- Платная подписка Claude (Pro или Max) — без неё Claude Code не работает.

## 1. Установите Git и GitHub CLI

Откройте **PowerShell** (Пуск → «PowerShell») и выполните по очереди:

```powershell
winget install --id Git.Git -e
```

```powershell
winget install --id GitHub.cli -e
```

Закройте PowerShell и откройте заново, чтобы команды подхватились. Проверьте:

```powershell
git --version; gh --version
```

## 2. Представьтесь Git

Подставьте своё имя и почту с GitHub:

```powershell
git config --global user.name "Имя Фамилия"
```

```powershell
git config --global user.email "you@example.com"
```

## 3. Войдите в GitHub

```powershell
gh auth login --scopes project
```

Отвечайте так: **GitHub.com → HTTPS → Yes → Login with a web browser**. Скопируйте
код из окна, вставьте его в открывшемся браузере и подтвердите.

Флаг `--scopes project` обязателен: без него Claude не сможет писать в доску задач.
Если вы уже входили раньше, просто добавьте право:

```powershell
gh auth refresh -s project
```

## 4. Скачайте репозиторий

```powershell
git clone https://github.com/gamcrehub/org.git D:\org
```

Папку `D:\org` можно заменить на любую другую.

## 5. Установите и запустите Claude

1. Скачайте приложение Claude: [claude.ai/download](https://claude.ai/download), установите
   и войдите в свой аккаунт.
2. Откройте вкладку **Code**.
3. Выберите папку `D:\org` и начните сессию.

Claude сам использует установленные `git` и `gh`, поэтому отдельно настраивать доступ
не нужно: он работает от вашего имени на GitHub.

Учить Claude тоже не нужно. В репозитории лежит файл [CLAUDE.md](CLAUDE.md), Claude
читает его в начале каждой сессии. Там описано, как устроен сайт и какими командами
работать с доской задач. Хотите поменять его поведение — поправьте этот файл.

> Вместо приложения можно поставить консольную версию:
> `irm https://claude.ai/install.ps1 | iex`, затем в папке проекта набрать `claude`.

## 6. Проверьте, что всё работает

Напишите Claude:

> Покажи задачи с доски https://github.com/users/gamcrehub/projects/1

Он выполнит `gh project item-list 1 --owner gamcrehub` и выведет список. Если пришла
ошибка про права (`scope`), повторите шаг 3 с `gh auth refresh -s project`.

## Как ставить задачи через Claude

Пишите обычным языком, например:

> Добавь в доску задачу «Обновить расписание на январь», в описании: проверить даты и цены.

Claude создаст карточку командой вида:

```powershell
gh project item-create 1 --owner gamcrehub --title "Обновить расписание на январь" --body "Проверить даты и цены"
```

Другие полезные просьбы:

- «Поправь текст на странице rules.html и отправь изменения на GitHub» — Claude
  изменит файл, сделает коммит и `git push`.
- «Подтяни последние изменения» — `git pull`, делайте это перед началом работы.

Claude спрашивает разрешение перед командами, которые что-то меняют. Читайте, что он
предлагает, и жмите **Allow**, только если согласны.
