import { Client, Identifier, IdentifierKind, LogLevel, Signer, XmtpEnv } from '@xmtp/node-sdk';
import { ethers } from 'ethers';

const env = (process.env.XMTP_ENV as XmtpEnv) || 'dev';

let client: Client|null = null;

const getDbName = (publicAddress: string): string => {
  return `/app/resources/private/${publicAddress}.db3`;
}

const getIdentifier = (publicAddress: string): Identifier => ({
  identifier: publicAddress,
  identifierKind: IdentifierKind.Ethereum,
});

const publicAddressesToIdentifiers = (publicAddresses: Array<string>): Array<Identifier> => {
  return publicAddresses.map(getIdentifier);
};

const normalizePublicAddresses = (publicAddresses: Array<string>): Array<string> => {
  return publicAddresses.map((publicAddress) => publicAddress.toLowerCase());
};

export const getPersistentClient = (): Client|null => {
  return client;
};

export const initPersistentClient = async (privateKey: string): Promise<Client | null> => {
  const createdClient = await createClient(privateKey);

  return (client = createdClient);
};

export const createClient = async (privateKey: string): Promise<Client|null> => {
  const wallet = new ethers.Wallet(privateKey);
  const signer: Signer = {
    type: 'EOA',
    getIdentifier: () => getIdentifier(wallet.address),
    signMessage: async (message: string): Promise<Uint8Array> => {
      const result = await wallet.signMessage(message);

      return Buffer.from(result.slice(2), 'hex');
    },
  };

  return Client.create(
    signer,
    {
      env: env,
      // loggingLevel: LogLevel.trace,
      structuredLogging: true,
      disableAutoRegister: false,
      dbPath: getDbName(wallet.address),
      dbEncryptionKey: Buffer.from(privateKey, 'hex'),
    },
  )
    .catch(() => {
      return null;
    })
  ;
};

export const publicAddressesToInboxesIds = async (
  client: Client,
  publicAddresses: Array<string>,
): Promise<Array<string>> => {
  const normalizedPublicAddresses = normalizePublicAddresses(publicAddresses);

  const identifiers = publicAddressesToIdentifiers(normalizedPublicAddresses);
  const canMessage = await client.canMessage(identifiers);
  console.log(canMessage);

  let result = false;
  if (canMessage.size) {
    result = true;

    for (const publicAddress of normalizedPublicAddresses) {
      result &&= (canMessage.get(publicAddress) || false);
    }
  }
  if (!result) {
    throw new Error('You are not allowed to message to all these users');
  }

  const inboxesPromises: Array<Promise<string | null>> = [];
  identifiers.map((id) => {
    inboxesPromises.push(client.getInboxIdByIdentifier(id));
  });
  const inboxes = await Promise.all(inboxesPromises);

  if (inboxes.length !== inboxesPromises.length) {
    throw new Error('Not all provided addresses have been registered in blockchain messenger');
  }

  const inboxesIds: Array<string> = [];

  inboxes.forEach((inboxId: string|null) => {
    if (!!inboxId) {
      inboxesIds.push(inboxId);
    }
  });

  return inboxesIds;
}
