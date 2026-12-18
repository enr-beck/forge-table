export { PROTOCOL_VERSION } from "./version.ts";

/**
 * Message envelope shared by all messages. Concrete message types are added in phase 003,
 * each together with its Java counterpart and a contract test.
 */
export interface Envelope<TType extends string, TPayload> {
  readonly v: number;
  readonly type: TType;
  readonly payload: TPayload;
}
