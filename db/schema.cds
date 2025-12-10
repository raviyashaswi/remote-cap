namespace my.employee.remote;

using {
      cuid,
      managed
} from '@sap/cds/common';

entity Employees {
      key ID         : Integer;
          name       : String @mandatory;
          role       : Association to Roles;
          remote     : Composition of many Remote
                             on remote.employee = $self;
          allocation : Composition of Allocation
                             on allocation.employee = $self;
}

entity Remote : cuid, managed {
      employee    : Association to Employees;
      remoteDoc   : Doc;
      destination : Destination default 1 @assert.range: true;
      fromDate    : Date;
      toDate      : Date;
      days        : Integer;
      hours       : Integer;
      remarks     : String;
      status      : Status;
}

entity Allocation : cuid {
      employee : Association to Employees;
      uDays    : Decimal;
      uHours   : Integer;
      rDays    : Decimal;
      rHours   : Integer;

}

entity Roles {
      key rID       : Integer;
          rName     : String;
          tDays     : Integer;
          tHours    : Integer;
          employees : Association to many Employees
                            on employees.role = $self;
}

entity PublicHolidays {
      key date : Date;
          day  : String;
}

type Destination : Integer enum {
      inCountry = 1;
      forgienCountry = 2;
}

type Status      : Integer enum {
      canceled = -1;
      pending = 0;
      approved = 1;
}

type Doc {
      name : String;
      id   : String;
      link : String;
}

extend Employees with {
      email : String @unique;
};
