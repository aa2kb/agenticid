import { physicalD1Name } from "./physical-name";

export const D1_UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

type Mapping = { instanceUuid: string; physicalName: string };

/** Only accept a mapping consistent with the immutable instance id used at provisioning. */
export function isCustomerInstance({ instanceUuid, physicalName }: Mapping): boolean {
  return D1_UUID.test(instanceUuid) && physicalName === physicalD1Name(instanceUuid);
}
