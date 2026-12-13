CREATE TABLE discussions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
 patient_id uuid,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 target_id text,
 subject text NOT NULL,
 clinical boolean NOT NULL,
 urgent boolean NOT NULL,
 pinned boolean NOT NULL DEFAULT false,
 sequence int NOT NULL DEFAULT 1,
 version int NOT NULL DEFAULT 1,
 task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
 closed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(clinic_id,id),
 FOREIGN KEY (clinic_id,patient_id) REFERENCES patients(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY (clinic_id,target_id) REFERENCES clinic_members(clinic_id,user_id) ON DELETE SET NULL (target_id)
);
CREATE INDEX discussions_by_date ON discussions(clinic_id,updated_at DESC);
CREATE INDEX discussions_by_patient ON discussions(clinic_id,patient_id);

CREATE TABLE remarks (
 clinic_id uuid NOT NULL,
 discussion_id uuid NOT NULL,
 ordinal int NOT NULL,
 body text NOT NULL,
 author_id text REFERENCES "user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(discussion_id,ordinal),
 FOREIGN KEY(clinic_id,discussion_id) REFERENCES discussions(clinic_id,id) ON DELETE CASCADE
);

CREATE TABLE acknowledgements (
 clinic_id uuid NOT NULL,
 discussion_id uuid NOT NULL,
 user_id text NOT NULL,
 latest int NOT NULL,
 seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(discussion_id,user_id),
 FOREIGN KEY(clinic_id,discussion_id) REFERENCES discussions(clinic_id,id) ON DELETE CASCADE,
 FOREIGN KEY(clinic_id,user_id) REFERENCES clinic_members(clinic_id,user_id) ON DELETE CASCADE
);
