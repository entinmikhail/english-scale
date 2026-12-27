FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY content ./content
COPY web ./web
RUN mkdir data && chown node data
USER node
ENV PORT=3000
EXPOSE 3000
VOLUME /app/data
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
