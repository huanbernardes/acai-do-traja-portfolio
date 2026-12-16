const app = require("./app");
const logger = require("./utils/logger");

const port = process.env.PORT || 3333;

app.listen(port, () => {
  logger.info("api_started", { port: Number(port) });
});
