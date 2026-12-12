import { createDemoApp } from "./src/app.js";

const port = Number(process.env.PORT || 4421);
const { server } = createDemoApp();

server.listen(port, "127.0.0.1", () => {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  console.log(`Carapace playground listening on ${baseUrl}`);
  console.log(`Open ${baseUrl}/inspect/receipts to run and inspect both scenarios.`);
  console.log("Or use npm run scenario:normal and npm run scenario:suspicious.");
});
