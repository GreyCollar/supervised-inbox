export interface Mail {
  to: string;
  subject: string;
  text: string;
}

type Transport = (mail: Mail) => Promise<void>;

const consoleTransport: Transport = async (mail) => {
  console.log(
    `\n[mail] to: ${mail.to}\n[mail] subject: ${mail.subject}\n${mail.text}\n`
  );
};

let current: Transport = consoleTransport;

const mailer = {
  send(mail: Mail): Promise<void> {
    return current(mail);
  },
  use(next: Transport | null): void {
    current = next ?? consoleTransport;
  },
};

export default mailer;
