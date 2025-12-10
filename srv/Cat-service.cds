using my.employee.remote as my from '../db/schema';

    @(requires: 'authenticated-user')
service CatService @(
    path    : '/cat',
) {
    @restrict: [{ grant: '*', where: 'createdBy = $user.email' }]
    entity Remote     as projection on my.Remote order by createdAt desc;
    entity Holiday    as projection on my.PublicHolidays;
    
    @restrict: [{ grant: '*', where: 'email = $user.email' }]
    entity Employees  as projection on my.Employees;    
    entity Roles      as projection on my.Roles;
    entity Allocation as projection on my.Allocation;
    // function EmployeeDetail() returns String
    // action uploadToGoogle(fileName: String, content: LargeBinary) returns String
    action RemoteAction(rid:UUID, fileName: String, content: LargeBinary, fromDate: Date, toDate: Date, employee_ID: Integer, hours:Integer, days:Integer, remarks:String, status:Integer, destination:Integer) 
        returns {
        State: String;
        Sstate:String;
        };
    action deleteFileAction(rid:UUID,id:String) 
        returns {
        status:String
        };
}