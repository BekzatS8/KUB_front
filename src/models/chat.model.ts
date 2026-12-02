export interface MemberStatus {
    user_id: number;
    is_online: boolean;
    last_seen: string;
}

export interface ChatParticipantLite {
    user_id: number;
    display_name: string;
    role_code?: string;
    role_name?: string;
    email?: string;
    online?: boolean;
    last_seen?: string;
}

export interface Chat {
    id: number;
    name: string;
    is_group: boolean;
    creator_id?: number;
    members: number[];
    member_statuses: MemberStatus[];
    member_profiles?: ChatParticipantLite[];
    counterparty?: ChatParticipantLite;
    last_message_text: string;
    last_message_at: string;
    // Мессенджер (02.12.2026): кто прислал последним и что (фото/видео/голосовое/файл).
    last_message_sender_id?: number;
    last_message_kind?: "photo" | "video" | "voice" | "file" | "";
    avatar_url?: string;
    my_role?: "owner" | "admin" | "member" | "";
    online: boolean;
    last_seen?: string;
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

export interface MessageQuote {
    id: number;
    sender_id: number;
    sender_name: string;
    text: string;
    attachment_kind?: string;
    is_deleted: boolean;
}

export interface MessageReaction {
    emoji: string;
    user_ids: number[];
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
    edited_at?: string | null;
    is_deleted?: boolean;
    sender_profile?: { user_id: number; display_name: string; avatar_url?: string | null };
    reply_to_id?: number | null;
    reply_to?: MessageQuote | null;
    forwarded_from_user_id?: number | null;
    forwarded_from_name?: string;
    mention_ids?: number[];
    reactions?: MessageReaction[];
    is_pinned?: boolean;
    // только на клиенте: сообщение ещё отправляется
    pending?: boolean;
}

export interface ChatPin {
    message_id: number;
    pinned_by: number;
    pinned_at: string;
    text?: string;
    sender_id?: number;
    attachment_kind?: string;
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
    reply_to_id?: number;
    forward_message_id?: number;
    mention_ids?: number[];
};
