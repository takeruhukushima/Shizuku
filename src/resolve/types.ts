// MAGI
export type StrongRef = { uri: string; cid: string }

export type AtUri = {
  did: string
  collection: string
  rkey: string
}

export type DidDocument = {
  id: string
  alsoKnownAs?: string[]
  service?: Array<{
    id: string
    type: string
    serviceEndpoint: string
  }>
}

export type ResolvedRecord<T = Record<string, unknown>> = {
  uri: string
  cid: string
  value: T
}

export type RecordState =
  | 'valid'
  | 'revoked'
  | 'revoked-or-inconsistent'
  | 'expired'
  | 'not-found'
  | 'unavailable'

export type EvidenceState = 'consistent' | 'inconsistent' | 'unavailable'
export type IssuerState = 'trusted' | 'untrusted' | 'requester-issued' | 'not-evaluated'

export type VerificationResult = {
  credentialUri: string
  credentialCid?: string
  recordState: RecordState
  evidenceState: EvidenceState
  issuerState: IssuerState
  issuerDid: string
  issuerHandle?: string
  didMethod: string
  credential?: Record<string, unknown>
  submission?: Record<string, unknown>
  bounty?: Record<string, unknown>
  revocation?: Record<string, unknown>
  checks: Array<{ id: string; ok: boolean; detail: string }>
}
// /MAGI
