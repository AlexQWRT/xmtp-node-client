import * as commander from 'commander';
import { Dm, ExtractCodecContentTypes, Group } from '@xmtp/node-sdk';
import { writeLine } from '../io';
import { XmtpService } from '../../utils/xmtp';

export const addSendMessageCommand = (program: commander.Command) => {
  program
    .command('groups:sendMessage')
    .argument('groupId')
    .argument('message')
    .action(async (groupId, message) => {
      const client = XmtpService.getPersistentClient();
      if (!client) {
        return;
      }

      const group: Group<ExtractCodecContentTypes>|Dm<ExtractCodecContentTypes>|undefined =
        await client.conversations.getConversationById(groupId);

      if (!(group instanceof Group)) {
        writeLine('Group not found');

        return;
      }

      await group.send(message);
    })
  ;
}