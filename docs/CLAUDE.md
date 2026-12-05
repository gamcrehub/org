# gamcrehub/org

Статический сайт клуба на GitHub Pages: https://gamcrehub.github.io/org/
Сборки нет: правим HTML в корне (`index.html`, `rules.html`, `raspis.html`,
`darkroom.html`, `privacy.html`), картинки в `img/`, `git push` в `main` публикует сайт.

Новичкам: установка и вход описаны в [SETUP.md](SETUP.md).

## Работа с git

- Перед началом работы: `git pull`.
- Коммиты по-английски, в повелительном наклонении: «Add …», «Fix …».
- Пушим в `main` только после того, как пользователь согласился.

## Доска задач

Доска: https://github.com/users/gamcrehub/projects/1 — пользовательский проект,
номер `1`, владелец `gamcrehub`. Все команды через `gh`. Токену нужен scope `project`;
если `gh` пишет `missing required scopes`, попроси пользователя выполнить
`gh auth refresh -s project` (сам токен не трогай).

Посмотреть задачи:

```
gh project item-list 1 --owner gamcrehub --limit 100
```

Добавить задачу (черновик на доске):

```
gh project item-create 1 --owner gamcrehub --title "<заголовок>" --body "<описание>"
```

Если задача про код этого репозитория и пользователь хочет issue, создай issue и
положи его на доску:

```
gh issue create --repo gamcrehub/org --title "<заголовок>" --body "<описание>"
gh project item-add 1 --owner gamcrehub --url <ссылка на issue>
```

Поменять статус или другое поле. Сначала узнай ID доски, полей и вариантов:

```
gh project view 1 --owner gamcrehub --format json --jq .id
gh project field-list 1 --owner gamcrehub --format json
```

Затем:

```
gh project item-edit --project-id <ID доски> --id <ID карточки> --field-id <ID поля> --single-select-option-id <ID варианта>
```

Правила:

- Заголовок короткий, по-русски, начинается с глагола: «Обновить расписание на январь».
- Перед созданием проверь `item-list`, нет ли уже такой задачи.
- Пачку из нескольких задач сначала покажи пользователю списком и создавай после «да».
- После создания назови заголовок и дай ссылку на доску.
