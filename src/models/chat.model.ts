export interface MemberStatus {
    user_id: number;
    is_online: boolean;
    last_seen: string;
}

export interface Chat {
    id: number;
    name: string;
    is_group: boolean;
    members: number[];
    member_statuses: MemberStatus[];
    last_message_text: string;
    last_message_at: string;
    online: boolean;
    unread_count: number;
    created_at: string;
}

// Attachment of an internal chat message: name and type, so photos, video
// and voice messages are shown inline.
export interface MessageAttachment {
    id: string;
    url: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
}

export interface Message {
    id: number;
    chat_id: number;
    sender_id: number;
    text: string;
    attachments: string[];
    attachment_items?: MessageAttachment[];
    is_read?: boolean;
    created_at: string;
}

export type CreatePersonalChatRequest = {
    user_id: number;
};

export type CreateGroupChatRequest = {
    name: string;
    members: number[];
};

export type AddMembersRequest = {
    members: number[];
};

export type SendMessageRequest = {
    text: string;
    attachments: string[];
    attachment_ids?: string[];
};