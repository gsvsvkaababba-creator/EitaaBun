import type { Request, Response } from 'express';
import Caller from '../MTCaller';
import { PeerType } from '../utils';
import Controller from './Controller';
import SessionManager from './SessionManager';

class MessageController extends Controller {

    public sendMessage = async (req: Request, resp: Response) => {
        let { phone, message, id, access_hash, type, replyTo } = req.body;
        let tp = PeerType.CHANNEL;
        if (type) {
            if (type == "user") {
                tp = PeerType.USER;
            } else if (type == "chat") {
                tp = PeerType.CHAT;
            } else {
                tp = PeerType.CHANNEL;
            }
        }

        if (!this.hasValue(access_hash)) {
            access_hash = 0;
        }
        if (!this.hasValue(message)) {
            this.sendError(resp, "there must be a message field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in sendMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const send_ = async () => await caller.sendMessage(message, id, access_hash, tp, replyTo);
            const _res = await this.callMethod(send_, resp, phone, caller);

            if (_res && _res._) {
                if (_res._ == "updateShortSentMessage" || _res._ == "updates") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in sendMessage:\n" + _res);
                }
            } else {
                this.sendError(resp, "the body of sendMessage is empty");
            }
        }
    }

    public sendMedia = async (req: Request, resp: Response) => {
        let { phone, message, id, access_hash, type, media_type, path } = req.body;

        if (!media_type) {
            media_type = "photo";
        }
        let tp = PeerType.CHANNEL;
        if (type) {
            if (type == "user") {
                tp = PeerType.USER;
            } else if (type == "chat") {
                tp = PeerType.CHAT;
            } else {
                tp = PeerType.CHANNEL;
            }
        }

        if (!this.hasValue(access_hash)) {
            access_hash = 0;
        }
        if (!this.hasValue(path)) {
            this.sendError(resp, "there must be a path field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!message) {
            message = "";
        }

        if (this.checkPhone(resp, phone, "Session does not exist in sendMedia")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            await this.callMethod(async () => await caller.getState(), resp, phone, caller);
            const upload = async () => await caller.uploadFile(path, tp);
            const file = await this.callMethod(upload, resp, phone, caller);
            if (!file) {
                this.sendError(resp, "there is no file");
                return;
            }

            let _res;
            if (media_type == "photo") {
                const send_ = async () => await caller.sendPhoto(id, access_hash, tp, file, message);
                _res = await this.callMethod(send_, resp, phone, caller);
            } else if (media_type == "file") {
                const send_ = async () => await caller.sendFile(id, access_hash, tp, file, message);
                _res = await this.callMethod(send_, resp, phone, caller);
            } else {
                this.sendError(resp, `media type ${media_type} is not supported`);
                return;
            }

            if (_res && _res._) {
                if (_res._ == "updateShortSentMessage" || _res._ == "updates") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in sendMedia:\n" + _res);
                }
            } else {
                this.sendError(resp, "the body of sendMedia is empty");
            }
        }
    }

    public forwardMessage = async (req: Request, resp: Response) => {
        let { phone, from_id, from_access_hash,
            from_type, to_id, to_access_hash, to_type, fw_msg_ids, with_auther } = req.body;

        if (!this.hasValue(to_access_hash)) to_access_hash = 0;
        if (!this.hasValue(from_access_hash)) from_access_hash = 0;
        if (!this.hasValue(from_id)) {
            this.sendError(resp, "there must be a from_id field");
            return;
        }
        if (!this.hasValue(to_id)) {
            this.sendError(resp, "there must be a to_id field");
            return;
        }
        if (!this.hasValue(fw_msg_ids)) {
            this.sendError(resp, "there must be a fw_msg_ids field");
            return;
        }
        if (with_auther == null) with_auther = false;

        let from_tp = PeerType.CHANNEL;
        if (from_type == "user") from_tp = PeerType.USER;
        else if (from_type == "chat") from_tp = PeerType.CHAT;

        let to_tp = PeerType.CHANNEL;
        if (to_type == "user") to_tp = PeerType.USER;
        else if (to_type == "chat") to_tp = PeerType.CHAT;

        if (this.checkPhone(resp, phone, "Session does not exist in forwardMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const forward = async () => await caller.forwardMessages(fw_msg_ids, from_id, from_tp, to_id, to_tp, from_access_hash, to_access_hash, with_auther);
            const _res = await this.callMethod(forward, resp, phone, caller);

            if (_res && _res._) {
                if (_res._ == "updates") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in forwardMessage:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of forwardMessage is empty");
            }
        }
    }

    public pinMessage = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, msg_id, type, unpin } = req.body;

        if (!this.hasValue(msg_id)) {
            this.sendError(resp, "there must be a msg_id field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!access_hash) access_hash = 0;
        if (unpin == null) unpin = false;

        let tp = PeerType.CHANNEL;
        if (type == "user") tp = PeerType.USER;
        else if (type == "chat") tp = PeerType.CHAT;

        if (this.checkPhone(resp, phone, "Session does not exist in pinMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const pin = async () => await caller.updatePinnedMessage(tp, msg_id, id, access_hash, !unpin);
            const _res = await this.callMethod(pin, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "updates") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in pinMessage:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of pinMessage is empty");
            }
        }
    }

    public editMessage = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, message, msg_id, type } = req.body;
        if (!message) message = "";
        if (!this.hasValue(msg_id)) {
            this.sendError(resp, "there must be a msg_id field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!access_hash) access_hash = 0;

        let tp = PeerType.CHANNEL;
        if (type == "user") tp = PeerType.USER;
        else if (type == "chat") tp = PeerType.CHAT;

        if (this.checkPhone(resp, phone, "Session does not exist in editMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const edit = async () => await caller.editMessage(message, id, access_hash, msg_id, tp);
            const _res = await this.callMethod(edit, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "updates") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in editMessage:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of editMessage is empty");
            }
        }
    }

    public deleteMessage = async (req: Request, resp: Response) => {
        let { phone, msg_ids, type, id, access_hash } = req.body;
        if (!this.hasValue(msg_ids)) {
            this.sendError(resp, "there must be a msg_ids field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!access_hash) access_hash = 0;

        let tp = PeerType.CHANNEL;
        if (type == "user") tp = PeerType.USER;
        else if (type == "chat") tp = PeerType.CHAT;

        if (this.checkPhone(resp, phone, "Session does not exist in deleteMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const del = tp == PeerType.CHANNEL
                ? async () => await caller.deleteChannelMessage(msg_ids, id)
                : async () => await caller.deleteMessage(msg_ids, true);
            const _res = await this.callMethod(del, resp, phone, caller);

            if (_res && _res._) {
                if (_res._ == "messages.affectedMessages") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in deleteMessage:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of deleteMessage is empty");
            }
        }
    }

    public readMessage = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, type, offset, size, downward } = req.body;
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!this.hasValue(access_hash)) access_hash = 0;

        let tp = PeerType.CHANNEL;
        if (type == "user") tp = PeerType.USER;
        else if (type == "chat") tp = PeerType.CHAT;

        if (!offset) offset = 0;
        if (!size) size = 1000;
        if (downward == null) downward = false;
        const addOffset = downward ? -1 * size : 0;

        if (this.checkPhone(resp, phone, "Session does not exist in readMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const read = async () => await caller.getHistory(id, tp, offset, addOffset, size);
            const _res = await this.callMethod(read, resp, phone, caller);
            if (_res && _res._) {
                if ((_res._ == "messages.messagesSlice" || _res._ == "messages.channelMessages") && _res.messages) {
                    const ls = _res.messages.map((m: any) => ({
                        id: m.id,
                        text: m.message,
                        date: m.date,
                        from: m.from_id,
                        to: m.peer_id,
                        media: m.media,
                        fwd: m.fwd_from
                    }));
                    resp.send({ messages: ls });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in readMessage:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of readMessage is empty");
            }
        }
    }

    public markMessageAsRead = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, type, msg_id } = req.body;
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!access_hash) access_hash = 0;

        if (this.checkPhone(resp, phone, "Session does not exist in markMessageAsRead")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const method = type == "user"
                ? async () => await caller.readMessageHistory(msg_id, id, access_hash)
                : async () => await caller.readChannelHistory(msg_id, id);

            const _res = await this.callMethod(method, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "boolTrue") {
                    resp.send({ result: "ok" });
                } else if (_res._ == "boolFalse") {
                    this.sendError(resp, "cannot mark messages");
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in markMessageAsRead:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of markMessageAsRead is empty");
            }
        }
    }

    public getDialogs = async (req: Request, resp: Response) => {
        let { phone, date } = req.body;
        if (!date) date = 0;

        if (this.checkPhone(resp, phone, "Session does not exist in getDialogs")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const _res = await this.callMethod(async () => await caller.getDialogs(0, 100, date), resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "messages.dialogs" || _res._ == "messages.dialogsSlice") {
                    resp.send({
                        last_date: _res?.messages?.[0]?.date,
                        dialogs: _res.dialogs,
                        messages: _res.messages,
                        chats: _res.chats,
                        users: _res.users
                    });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in getDialogs:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of getDialogs is empty");
            }
        }
    }

    public latestCode = async (req: Request, resp: Response) => {
        const phone = String(req.body?.phone || "").trim();
        if (!phone) {
            this.sendError(resp, "phone is required");
            return;
        }
        if (!this.checkPhone(resp, phone, "Session does not exist in latestCode")) {
            return;
        }
        try {
            const caller: Caller = SessionManager.getMe().get(phone);
            const dialogsRes: any = await this.callMethod(
                async () => await caller.getDialogs(0, 30, 0),
                resp,
                phone,
                caller
            );
            if (!dialogsRes || !Array.isArray(dialogsRes.messages)) {
                if (!resp.headersSent) {
                    resp.send({ ok: false, code: "", error: "no messages" });
                }
                return;
            }

            const sorted = [...dialogsRes.messages].sort(
                (a, b) => Number(b?.date || 0) - Number(a?.date || 0)
            );

            for (const m of sorted) {
                const txt = String(m?.message || "");
                if (!txt.includes("کد ورود") && !txt.includes("ایتا")) continue;
                const match = txt.match(/(?<!\d)(\d{5})(?!\d)/);
                if (match) {
                    resp.send({ ok: true, code: match[1], date: m?.date || 0 });
                    return;
                }
            }

            for (const m of sorted) {
                const txt = String(m?.message || "");
                const match = txt.match(/(?<!\d)(\d{5})(?!\d)/);
                if (match) {
                    resp.send({ ok: true, code: match[1], date: m?.date || 0 });
                    return;
                }
            }

            resp.send({ ok: false, code: "", error: "code not found" });
        } catch {
            if (!resp.headersSent) {
                this.sendError(resp, "error in latestCode");
            }
        }
    }

    public getFile = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, file_reference, type, offset } = req.body;
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!this.hasValue(access_hash)) {
            this.sendError(resp, "there must be an access_hash field");
            return;
        }
        if (!this.hasValue(file_reference)) {
            this.sendError(resp, "there must be a file_reference field");
            return;
        }

        if (!type) type = "photo";
        if (!offset) offset = 0;

        if (this.checkPhone(resp, phone, "Session does not exist in getFile")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const _res = type == "photo"
                ? await this.callMethod(async () => await caller.getPhoto(Object.values(file_reference), id, access_hash, offset), resp, phone, caller)
                : await this.callMethod(async () => await caller.getDocumentFile(Object.values(file_reference), id, access_hash, offset), resp, phone, caller);

            if (_res && _res._) {
                if (_res._ == "upload.file") {
                    resp.send({ data: [..._res.bytes] });
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in getFile:\n" + JSON.stringify(_res));
                }
            } else {
                this.sendError(resp, "the body of getFile is empty");
            }
        }
    }
}

export default new MessageController();
