import type { Request, Response } from 'express';
import Caller from '../MTCaller';
import { PeerType } from '../utils';
import Controller from './Controller';
import SessionManager from './SessionManager';

class MessageController extends Controller {

    private resolvePeerType(type?: string): PeerType {
        if (type == "user") return PeerType.USER;
        if (type == "chat") return PeerType.CHAT;
        return PeerType.CHANNEL;
    }

    public sendMessage = async (req: Request, resp: Response) => {
        let { phone, message, id, access_hash, type, replyTo } = req.body;
        const tp = this.resolvePeerType(type);

        if (!this.hasValue(access_hash)) access_hash = 0;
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
            const _res = await this.callMethod(
                async () => await caller.sendMessage(message, id, access_hash, tp, replyTo),
                resp, phone, caller
            );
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

    public readMessage = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, type, offset, size, downward } = req.body;
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!this.hasValue(access_hash)) access_hash = 0;

        const tp = this.resolvePeerType(type);
        offset = offset || 0;
        size = size || 1000;
        const addOffset = downward ? -1 * size : 0;

        if (this.checkPhone(resp, phone, "Session does not exist in readMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const _res = await this.callMethod(
                async () => await caller.getHistory(id, tp, offset, addOffset, size),
                resp, phone, caller
            );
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

    public getDialogs = async (req: Request, resp: Response) => {
        let { phone, date } = req.body;
        date = date || 0;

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
        resp.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        resp.setHeader("Pragma", "no-cache");
        resp.setHeader("Expires", "0");

        const phone = String(req.body?.phone || "").trim();
        if (!phone) {
            this.sendError(resp, "phone is required");
            return;
        }
        if (!this.checkPhone(resp, phone, "Session does not exist in latestCode")) {
            return;
        }

        const extractCode = (text: string): string | null => {
            const clean = String(text || "");
            const match = clean.match(/(?<!\d)(\d{5})(?!\d)/);
            return match ? match[1] : null;
        };

        try {
            const caller: Caller = SessionManager.getMe().get(phone);
            const dialogsRes: any = await this.callMethod(
                async () => await caller.getDialogs(0, 30, 0),
                resp,
                phone,
                caller
            );
            if (!dialogsRes) return;

            const candidates: Array<{ code: string; id: number; date: number; score: number }> = [];

            const dialogMsgs: any[] = Array.isArray(dialogsRes.messages) ? dialogsRes.messages : [];
            for (const m of dialogMsgs) {
                const txt = String(m?.message || "");
                const code = extractCode(txt);
                if (code) {
                    const isAuth = txt.includes("کد ورود") || txt.includes("ایتا") || txt.includes("فعال‌سازی");
                    candidates.push({
                        code,
                        id: Number(m?.id || 0),
                        date: Number(m?.date || 0),
                        score: isAuth ? 2 : 1
                    });
                }
            }

            const dialogs: any[] = Array.isArray(dialogsRes.dialogs) ? dialogsRes.dialogs : [];
            const users: any[] = Array.isArray(dialogsRes.users) ? dialogsRes.users : [];
            const chats: any[] = Array.isArray(dialogsRes.chats) ? dialogsRes.chats : [];

            const targets: Array<{ id: number; accessHash: number; tp: PeerType; priority: number }> = [];

            for (const d of dialogs.slice(0, 15)) {
                const peer = d?.peer;
                if (!peer) continue;
                if (peer._ === "peerUser") {
                    const u = users.find((x: any) => x.id === peer.user_id);
                    const title = String(u?.first_name || "") + " " + String(u?.last_name || "");
                    const isService = title.includes("ایتا") || title.includes("سرویس") || Boolean(u?.verified);
                    targets.push({
                        id: peer.user_id,
                        accessHash: Number(u?.access_hash || 0),
                        tp: PeerType.USER,
                        priority: isService ? 3 : 1
                    });
                } else if (peer._ === "peerChannel") {
                    const c = chats.find((x: any) => x.id === peer.channel_id);
                    const title = String(c?.title || "");
                    const isService = title.includes("ایتا") || title.includes("سرویس");
                    targets.push({
                        id: peer.channel_id,
                        accessHash: Number(c?.access_hash || 0),
                        tp: PeerType.CHANNEL,
                        priority: isService ? 3 : 1
                    });
                }
            }

            targets.sort((a, b) => b.priority - a.priority);

            for (const t of targets.slice(0, 8)) {
                try {
                    const hist: any = await caller.getHistory(t.id, t.tp, 0, 0, 8);
                    const hMsgs: any[] = Array.isArray(hist?.messages) ? hist.messages : [];
                    for (const m of hMsgs) {
                        const txt = String(m?.message || "");
                        const code = extractCode(txt);
                        if (code) {
                            const isAuth = txt.includes("کد ورود") || txt.includes("ایتا") || txt.includes("فعال‌سازی");
                            candidates.push({
                                code,
                                id: Number(m?.id || 0),
                                date: Number(m?.date || 0),
                                score: t.priority + (isAuth ? 5 : 0)
                            });
                        }
                    }
                } catch (err) {
                    console.error("latestCode getHistory err:", t.id, err);
                }
            }

            if (candidates.length === 0) {
                if (!resp.headersSent) {
                    resp.send({ ok: false, code: "", error: "code not found" });
                }
                return;
            }

            candidates.sort(
                (a, b) => (b.id - a.id) || (b.date - a.date) || (b.score - a.score)
            );
            const best = candidates[0];
            if (!resp.headersSent) {
                resp.send({ ok: true, code: best.code, id: best.id, date: best.date });
            }
        } catch (err) {
            console.error("latestCode err:", err);
            if (!resp.headersSent) {
                this.sendError(resp, "error in latestCode");
            }
        }
    }

    public getFile = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, file_reference, type, offset } = req.body;
        if (!this.hasValue(id) || !this.hasValue(access_hash) || !this.hasValue(file_reference)) {
            this.sendError(resp, "id, access_hash and file_reference are required");
            return;
        }
        type = type || "photo";
        offset = offset || 0;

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
