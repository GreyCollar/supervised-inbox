import * as link from "@canmingir/link-express/link";
import config from "./config";
import inbox from "./src/layer";

link
  .init(config)
  .then((app) => app.use(inbox({ demo: true })))
  .then(link.run)
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
