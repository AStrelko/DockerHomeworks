FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
RUN mkdir -p /data/files /data/metadata && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["npm", "start"]
