using my.employee.remote as my from '../db/schema';

service AdminService @(
    path    : '/admin',
    requires: 'authenticated-user'
) {
    entity Remote     as projection on my.Remote
                         order by
                             createdAt desc;

    entity Holiday    as projection on my.PublicHolidays;
    entity Employees  as projection on my.Employees;
    entity Roles      as projection on my.Roles;
    entity Allocation as projection on my.Allocation
    // function listFiles() returns String

}
