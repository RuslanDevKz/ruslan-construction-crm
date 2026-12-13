# Проверка API клиентов в Postman Desktop

Все четыре запроса выполнены в Postman Desktop на локальном сервере CRM. Для POST, PATCH и DELETE использовалась одна временная запись.

| Метод | Результат | Скриншот |
| --- | --- | --- |
| GET | 200 OK · Получен список из 29 клиентов | [Открыть GET](screenshots/01-GET.jpg) |
| POST | 201 Created · Создан клиент Postman Demo | [Открыть POST](screenshots/02-POST.jpg) |
| PATCH | 200 OK · Имя изменено на Postman Updated | [Открыть PATCH](screenshots/03-PATCH.jpg) |
| DELETE | 204 No Content · Временная запись удалена | [Открыть DELETE](screenshots/04-DELETE.jpg) |

## Проверка после перезапуска

GET списка вернул 200 OK и 29 записей. Контрольная сумма SHA-256 списка совпала с результатом до теста и с прямой выборкой из MongoDB Atlas. GET по идентификатору удалённого клиента вернул ожидаемый 404 Not Found.

[Инструкция для повторного запуска коллекции](README.md)
