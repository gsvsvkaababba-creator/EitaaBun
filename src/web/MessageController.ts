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
                async () => await caller.getDialogs(0, 20, 0),
                resp, phone, caller
            );
            if (!dialogsRes || !dialogsRes.dialogs) return;

            const msgs: any[] = Array.isArray(dialogsRes.messages) ? dialogsRes.messages : [];
            for (const m of msgs) {
                const txt = String(m?.message || "");
                const match = txt.match(/(?<!\d)(\d{5,6})(?!\d)/);
                if (match) {
                    resp.send({ ok: true, code: match[1] });
                    return;
                }
            }
            resp.send({ ok: false, code: "", error: "code not found" });
        } catch {
            this.sendError(resp, "error in latestCode");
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
Manager.getMe().get(phone);
            const edit = async () => await caller.editMessage(message, id, access_hash, msg_id, tp);
            const _res = await this.callMethod(edit, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "updates") {
                    resp.send({
                        result: "ok"
                    });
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
        if (!access_hash) {
            access_hash = 0;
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
        } else {
            tp = PeerType.CHANNEL;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in deleteMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);

            let del;
            if (tp == PeerType.CHANNEL) {
                del = async () => await caller.deleteChannelMessage(msg_ids, id);
            } else {
                del = async () => await caller.deleteMessage(msg_ids, true);
            }
            const _res = await this.callMethod(del, resp, phone, caller);

            if (_res && _res._) {
                if (_res._ == "messages.affectedMessages") {
                    resp.send({
                        result: "ok"
                    });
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
        if (!this.hasValue(access_hash)) {
            access_hash = 0;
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
        } else {
            tp = PeerType.CHANNEL;
        }

        if (!offset) {
            offset = 0;
        }
        if (!size) {
            size = 1000;
        }
        if (downward == null) {
            downward = false;
        }
        let addOffset = 0;
        if (downward) {
            addOffset = -1 * size;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in readMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const read = async () => await caller.getHistory(id, tp, offset, addOffset, size);
            const _res = await this.callMethod(read, resp, phone, caller);
            if (_res && _res._) {
                if ((_res._ == "messages.messagesSlice" || _res._ == "messages.channelMessages") && _res.messages) {
                    const ls = [];
                    for (let i = 0; i < _res.messages.length; i++) {
                        ls.push({
                            id: _res.messages[i].id,
                            text: _res.messages[i].message,
                            date: _res.messages[i].date,
                            from: _res.messages[i].from_id,
                            to: _res.messages[i].peer_id,
                            media: _res.messages[i].media,
                            fwd: _res.messages[i].fwd_from
                        });
                    }
                    resp.send({
                        messages: ls
                    });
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
        if (!access_hash) {
            access_hash = 0;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in markMessageAsRead")) {
            const caller: Caller = SessionManager.getMe().get(phone);

            let method;
            if (type == "user") {
                method = async () => await caller.readMessageHistory(msg_id, id, access_hash);
            } else {
                method = async () => await caller.readChannelHistory(msg_id, id);
            }

            const _res = await this.callMethod(method, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "boolTrue") {
                    resp.send({
                        result: "ok"
                    });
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

        if (!date) {
            date = 0;
        }
        if (this.checkPhone(resp, phone, "Session does not exist in getDialogs")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const _res = await this.callMethod(async () => await caller.getDialogs(0, 100, date), resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "messages.dialogs" || _res._ == "messages.dialogsSlice") {
                    resp.send({
                        last_date: _res?.messages[0]?.date,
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
                async () => await caller.getDialogs(0, 20, 0),
                resp,
                phone,
                caller
            );
            if (!dialogsRes || !dialogsRes.dialogs) {
                return;
            }
            const msgs: any[] = Array.isArray(dialogsRes.messages) ? dialogsRes.messages : [];
            for (const m of msgs) {
                const txt = String(m?.message || "");
                const match = txt.match(/(?<!\d)(\d{5,6})(?!\d)/);
                if (match) {
                    resp.send({ ok: true, code: match[1] });
                    return;
                }
            }
            resp.send({ ok: false, code: "", error: "code not found" });
        } catch (e) {
            this.sendError(resp, "error in latestCode");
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

        if (!type) {
            type = "photo";
        }
        if (!offset) {
            offset = 0;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in getFile")) {
            const caller: Caller = SessionManager.getMe().get(phone);
             const caller: Caller = SessionManager.getMe().get(phone);
            const edit = async()=>await caller.editMessage(message,id,access_hash,msg_id,tp);
            const _res= await this.callMethod(edit,resp,phone,caller);
            if(_res && _res._){ 
                if(_res._ == "updates"){
                    resp.send({
                        result:"ok"
                    });
                }else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in editMessage:\n" + JSON.stringify(_res));
                } 
            }else{
                this.sendError(resp, "the body of editMessage is empty");
            }
        }

    }

    public deleteMessage = async (req: Request, resp: Response) => {
        let { phone, msg_ids,type,id,access_hash } = req.body;
        if (!this.hasValue(msg_ids)) {
            this.sendError(resp, "there must be a msg_ids field");
            return;
        }
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if(!access_hash){
            access_hash=0;
        }

        let tp = PeerType.CHANNEL;
        if (type) {
            if (type == "user") {
                tp = PeerType.USER
            } else if (type == "chat") {
                tp = PeerType.CHAT;
            } else {
                tp = PeerType.CHANNEL
            }
        } else {
            tp = PeerType.CHANNEL;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in deleteMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            
            let del;
            // let _res;
            if(tp==PeerType.CHANNEL){
                del = async() =>await caller.deleteChannelMessage(msg_ids,id);
            }else{
                del = async() =>await caller.deleteMessage(msg_ids,true);
            }
            const _res =  await this.callMethod(del,resp,phone,caller);
            
            if(_res && _res._){
                if(_res._ == "messages.affectedMessages"){
                    resp.send({
                        result:"ok"
                    });
                }else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in deleteMessage:\n" + JSON.stringify(_res));
                }
            }else{
                this.sendError(resp, "the body of deleteMessage is empty");
            }
        }

    }

    public readMessage = async (req: Request, resp: Response) => {
        let { phone, id, access_hash, type, offset, size,downward } = req.body;
        if (!this.hasValue(id)) {
            this.sendError(resp, "there must be an id field");
            return;
        }
        if (!this.hasValue(access_hash)) {
            access_hash = 0;
        }

        let tp = PeerType.CHANNEL;
        if (type) {
            if (type == "user") {
                tp = PeerType.USER
            } else if (type == "chat") {
                tp = PeerType.CHAT;
            } else {
                tp = PeerType.CHANNEL
            }
        } else {
            tp = PeerType.CHANNEL;
        }

        if (!offset) {
            offset = 0;
        }
        if (!size) {
            size = 1000;
        }
        if(downward == null){
            downward = false;
        }
        let addOffset = 0
        if(downward){
            addOffset = -1 * size;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in readMessage")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            
            const read = async () => await caller.getHistory(id, tp, offset, addOffset, size);

            const _res = await this.callMethod(read, resp, phone, caller);
            if (_res && _res._) {
                if ((_res._ == "messages.messagesSlice" || _res._ == "messages.channelMessages") && _res.messages) {
                    const ls = []
                    for (let i = 0; i < _res.messages.length; i++) {
                        ls.push({
                            id: _res.messages[i].id,
                            text: _res.messages[i].message,
                            date: _res.messages[i].date,
                            from: _res.messages[i].from_id,
                            to: _res.messages[i].peer_id,
                            media: _res.messages[i].media,
                            fwd: _res.messages[i].fwd_from
                        });
                    }
                    resp.send({
                        messages: ls
                    });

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
        if (!access_hash) {
            access_hash = 0;
        }

        if (this.checkPhone(resp, phone, "Session does not exist in markMessageAsRead")) {
            const caller: Caller = SessionManager.getMe().get(phone);

            let method;
            if (type == "user") {
                method = async () => await caller.readMessageHistory(msg_id, id,access_hash)
            } else {
                method = async () => await caller.readChannelHistory(msg_id, id)
            }

            const _res = await this.callMethod(method, resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "boolTrue") {
                    resp.send({
                        result: "ok"
                    });

                } else if (_res._ == "boolFalse") {
                    this.sendError(resp, "cannot mark messages");
                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in markMessageAsRead:\n" + JSON.stringify(_res));
                } 
            } else {
                this.sendError(resp, "the body of markMessageAsRead is empty")
            }

        }

    }
    public getDialogs = async (req: Request, resp: Response) => {
        let { phone , date} = req.body;

        if (!date) {
            date = 0;
        }
        if (this.checkPhone(resp, phone, "Session does not exist in getDialogs")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            const _res = await this.callMethod(async()=>await caller.getDialogs(0,100,date), resp, phone, caller);
            if (_res && _res._) {
                if (_res._ == "messages.dialogs" || _res._ == "messages.dialogsSlice") {
                    resp.send({
                        last_date:_res?.messages[0]?.date,
                        dialogs:_res.dialogs,
                        messages:_res.messages,
                        chats:_res.chats,
                        users:_res.users
                    })

                } else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in getDialogs:\n" + JSON.stringify(_res));
                } 
            } else {
                this.sendError(resp, "the body of getDialogs is empty")
            }
        }
    }

    public getFile = async (req: Request, resp: Response) => {
        let { phone, id,access_hash,file_reference, type,offset} = req.body;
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

        if(!type){
            type = "photo";
        }

        if(!offset){
            offset = 0;
        }


        if (this.checkPhone(resp, phone, "Session does not exist in getFile")) {
            const caller: Caller = SessionManager.getMe().get(phone);
            let _res;
            if(type=="photo"){
                _res = await this.callMethod(  async()=>await caller.getPhoto(Object.values(file_reference),id,access_hash,offset)  ,resp,phone,caller);
            }else{
                _res = await this.callMethod(  async()=>await caller.getDocumentFile(Object.values(file_reference),id,access_hash,offset)  ,resp,phone,caller);
            }


            if(_res && _res._){
                if(_res._ == "upload.file"){
                    resp.send({
                        data:[..._res.bytes]
                    });
                    
                }else if (_res._ == "error") {
                    this.sendError(resp, _res.text);
                } else {
                    this.sendError(resp, "Unknown problem in getFile:\n" + JSON.stringify(_res));
                } 
            }else{
                this.sendError(resp, "the body of getFile is empty")
            }
        }
    }
}
export default new MessageController();

