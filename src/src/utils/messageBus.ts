import { DecodedMessage, ExtractCodecContentTypes } from '@xmtp/node-sdk';

export class MessageBus {

  public handleMessage = (message: DecodedMessage<ExtractCodecContentTypes>): void => {
    console.log("New message:", message);
  }
}

export const messageBusInstance = new MessageBus();
