# Компактний офіційний Node.js образ.
FROM node:22-alpine

# Усі наступні команди виконуються у робочій папці /app.
WORKDIR /app

# Спочатку копіюємо тільки manifests — цей шар кешується Docker.
COPY package*.json ./

# Для production встановлюємо лише runtime-залежності.
RUN npm ci --omit=dev

# Копіюємо серверний код після встановлення залежностей.
COPY src ./src

ENV NODE_ENV=production

# Backend не потребує root-прав, тому запускається системним користувачем node.
USER node
EXPOSE 3000

# Команда npm start запускає src/index.js.
CMD ["npm", "start"]
