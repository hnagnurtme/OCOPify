export interface UserBrowsingSubject {
  type: 'USER';
  userId: string;
}

export interface VisitorBrowsingSubject {
  type: 'VISITOR';
  sessionId: string;
  rawToken: string;
}

export interface AnonymousBrowsingSubject {
  type: 'ANONYMOUS';
}

export type BrowsingSubject =
  UserBrowsingSubject | VisitorBrowsingSubject | AnonymousBrowsingSubject;
