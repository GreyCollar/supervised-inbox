process.env.PROFILE = "TEST";
process.env.PROJECT_ID = "add6dfa4-45ba-4da2-bc5c-5a529610b52f";
process.env.JWT_SECRET = "test-secret";

const write = process.stdout.write.bind(process.stdout);
const accessLog = /^(GET|POST|PUT|PATCH|DELETE) \/\S* \d{3} /;

process.stdout.write = ((chunk: string | Uint8Array, ...rest: never[]) =>
  accessLog.test(String(chunk))
    ? true
    : write(chunk, ...rest)) as typeof process.stdout.write;
