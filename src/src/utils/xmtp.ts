import { Client, Identifier, IdentifierKind, LogLevel, Signer, XmtpEnv } from '@xmtp/node-sdk';
import { ethers } from 'ethers';

export class XmtpService {
  private static client: Client|null = null;

  public static getPersistentClient = (): Client|null => {
    return this.client;
  };

  public static initPersistentClient = async (privateKey: string): Promise<Client | null> => {
    const createdClient = await this.createClient(privateKey);

    return (this.client = createdClient);
  }

  public static createClient = async (privateKey: string): Promise<Client|null> => {
    const wallet = new ethers.Wallet(privateKey);
    const signer: Signer = {
      type: 'EOA',
      getIdentifier: () => this.getIdentifier(wallet.address),
      signMessage: async (message: string): Promise<Uint8Array> => {
        const result = await wallet.signMessage(message);

        return Buffer.from(result.slice(2), 'hex');
      },
    };
    const options = {
      env: this.getEnv(),
      // loggingLevel: LogLevel.trace,
      structuredLogging: true,
      disableAutoRegister: false,
      dbPath: this.getDbName(wallet.address),
      dbEncryptionKey: Buffer.from(privateKey, 'hex'),
    };

    return Client.create(signer, options)
      .then(async (client) => {
        // revoke all other installations
        const inboxId = client.inboxId;
        const inboxStates = await Client.inboxStateFromInboxIds([inboxId], this.getEnv());

        if (1 < inboxStates[0].installations.length) {
          console.log('Other installations detected. Revoking...');
          await client.revokeAllOtherInstallations();
        }

        return client;
      })
      .catch(async (e) => {
        console.error(e);

        const inboxId = this.extractInboxIdFromError(e);

        if (!inboxId) {
          return null;
        }

        // now we can deal with case of installations overflow
        const inboxStates = await Client.inboxStateFromInboxIds([inboxId], this.getEnv());

        const toRevokeInstallationBytes = inboxStates[0].installations.map((i) => i.bytes);

        await Client.revokeInstallations(
          signer,
          inboxId,
          toRevokeInstallationBytes,
          this.getEnv(),
        );

        return Client.create(signer, options);
      })
      .catch((e) => {
        console.error(e);

        return null;
      })
    ;
  };

  public static publicAddressesToInboxesIds = async (
    client: Client,
    publicAddresses: Array<string>,
  ): Promise<Array<string>> => {
    const normalizedPublicAddresses = this.normalizePublicAddresses(publicAddresses);

    const identifiers = this.publicAddressesToIdentifiers(normalizedPublicAddresses);
    const canMessage = await client.canMessage(identifiers);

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

  private static extractInboxIdFromError = (e: any): string|null => {
    return /(?<=InboxID )[0-9a-f]{64}/.exec(e.toString())?.at(0) || null;
  }

  private static getEnv = (): XmtpEnv => {
    return (process.env.XMTP_ENV as XmtpEnv) || 'dev';
  }

  private static getDbName = (publicAddress: string): string => {
    return `/app/resources/private/xmtp-dbs/${publicAddress}-${this.getEnv()}.db3`;
  }

  private static getIdentifier = (publicAddress: string): Identifier => ({
    identifier: publicAddress,
    identifierKind: IdentifierKind.Ethereum,
  })

  private static publicAddressesToIdentifiers = (publicAddresses: Array<string>): Array<Identifier> => {
    return publicAddresses.map(this.getIdentifier);
  }

  private static normalizePublicAddresses = (publicAddresses: Array<string>): Array<string> => {
    return publicAddresses.map((publicAddress) => publicAddress.toLowerCase());
  }
}
